// Session and transport for Librus Synergia. A port of the request rules of
// MichalZaniewicz/librus-synergia 0.3.36 (MIT): the same URLs, headers and
// status handling. One difference: iOS follows redirects and keeps cookies
// itself (NSURLSession + its cookie storage), so the redirect chain the
// library walks by hand is followed by the system here.
//
// The password lives only in memory here and in the iOS Keychain (store.tsx).
// Nothing in this file logs credentials, cookies or response bodies.
import { NativeModules } from 'react-native';

import type { Json } from './parse';

const SYNERGIA = 'https://synergia.librus.pl';
const PORTAL_LOGIN_URL = `${SYNERGIA}/loguj/portalRodzina`;
const REFRESH_URL = `${SYNERGIA}/refreshToken`;
const LOGOUT_URL = `${SYNERGIA}/wyloguj`;
const AUTH_URL = 'https://api.librus.pl/OAuth/Authorization?client_id=46';
export const DATA_URL = `${SYNERGIA}/gateway/api/2.0`;
const MESSAGES_BOOTSTRAP_URL = `${SYNERGIA}/wiadomosci3`;
export const MESSAGES_URL = 'https://wiadomosci.librus.pl/api';

const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36';
const LOGIN_HEADERS = {
  Accept: '*/*',
  'Accept-Language': 'en-US,en;q=0.9,pl;q=0.8',
  'Cache-Control': 'no-cache',
  'Content-Type': 'application/x-www-form-urlencoded',
  Origin: 'https://api.librus.pl',
  Pragma: 'no-cache',
  Referer: AUTH_URL,
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-origin',
  'User-Agent': USER_AGENT,
  'X-Requested-With': 'XMLHttpRequest',
};

const TIMEOUT_MS = 30000;
// Librus drops a session after about 10 minutes without a request.
const IDLE_REFRESH_MS = 8 * 60 * 1000;
const RETRY_LATER = [429, 502, 503, 504];
const CAPTCHA_MARKERS = ['captcha', 'recaptcha', 'g-recaptcha', 'hcaptcha'];

export type ErrorKind = 'network' | 'credentials' | 'captcha' | 'maintenance' | 'session' | 'nomessages' | 'unexpected';

export class LibrusError extends Error {
  kind: ErrorKind;
  status?: number;

  constructor(kind: ErrorKind, message: string, status?: number) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

let credentials: { username: string; password: string } | null = null;
let lastActive = 0;
let recoveredAt = 0;
let recovering: Promise<void> | null = null;
let messagesReady = false;

export function setCredentials(value: { username: string; password: string } | null): void {
  credentials = value;
  lastActive = 0;
  messagesReady = false;
}

async function raw(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, headers: { 'User-Agent': USER_AGENT, ...(init.headers as object) } });
  } catch {
    throw new LibrusError('network', 'No answer from Librus.');
  } finally {
    clearTimeout(timer);
  }
}

async function body(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    throw new LibrusError('network', 'The answer from Librus was cut off.');
  }
}

function checkCaptcha(text: string): void {
  const low = text.toLowerCase();
  if (CAPTCHA_MARKERS.some((m) => low.includes(m))) throw new LibrusError('captcha', 'Librus asks for a captcha.');
}

function retryLater(status: number): void {
  if (RETRY_LATER.includes(status)) throw new LibrusError('maintenance', `Librus answered HTTP ${status}.`, status);
}

function join(goTo: string): string {
  if (/^https?:\/\//i.test(goTo)) return goTo;
  return goTo.startsWith('/') ? `https://api.librus.pl${goTo}` : `https://api.librus.pl/OAuth/${goTo}`;
}

// The full login: the portal page (sets the API-side cookies), the login
// form POST, then the address Librus sends back, which ends on Synergia with
// the session cookie set. Confirmed by one read of `Me`.
export async function login(username: string, password: string): Promise<void> {
  retryLater((await raw(PORTAL_LOGIN_URL)).status);

  const form = `action=login&login=${encodeURIComponent(username)}&pass=${encodeURIComponent(password)}`;
  const posted = await raw(AUTH_URL, { method: 'POST', headers: LOGIN_HEADERS, body: form });
  const answer = await body(posted);
  retryLater(posted.status);
  checkCaptcha(answer);
  let goTo: unknown;
  try {
    goTo = (JSON.parse(answer.replace(/^﻿/, '')) as Json).goTo;
  } catch {
    throw new LibrusError('unexpected', 'The login answer was not JSON.', posted.status);
  }
  if (typeof goTo !== 'string' || !goTo) throw new LibrusError('credentials', 'Librus rejected the login.');

  checkCaptcha(await body(await raw(join(goTo))));

  const me = await raw(`${DATA_URL}/Me`);
  retryLater(me.status);
  if (me.status !== 200) throw new LibrusError('unexpected', 'Login finished without a session.', me.status);
  lastActive = Date.now();
  recoveredAt = Date.now();
  messagesReady = false;
}

async function refresh(): Promise<boolean> {
  try {
    const ok = (await raw(REFRESH_URL)).status === 200;
    if (ok) lastActive = Date.now();
    return ok;
  } catch {
    return false;
  }
}

// One recovery at a time, shared by every request that was rejected; and no
// second login within a minute, so an endpoint that answers 403 for its own
// reasons (an unpublished timetable) cannot cause a login loop.
function recover(): Promise<void> {
  if (recovering) return recovering;
  recovering = (async () => {
    messagesReady = false;
    if (Date.now() - recoveredAt < 60000) return;
    if (await refresh()) {
      recoveredAt = Date.now();
      return;
    }
    if (!credentials) throw new LibrusError('session', 'Not logged in.');
    await login(credentials.username, credentials.password);
  })().finally(() => {
    recovering = null;
  });
  return recovering;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT';
  json?: Json;
  // Wrap a bare JSON array under this key (some mailboxes answer with one).
  arrayKey?: string;
  // A success answer that is not a JSON object counts as {} (for writes).
  lenient?: boolean;
}

async function request(url: string, options: RequestOptions = {}): Promise<Json> {
  const response = await raw(url, {
    method: options.method ?? 'GET',
    ...(options.json ? { body: JSON.stringify(options.json), headers: { 'Content-Type': 'application/json' } } : {}),
  });
  retryLater(response.status);
  const text = await body(response);
  if (response.status === 401 || response.status === 403) {
    // "Insufficient scopes" on the data gateway: this account may not use the
    // endpoint at all; a new login would not help.
    if (response.status === 401 && url.startsWith(`${DATA_URL}/`) && text.toLowerCase().includes('insufficient scopes')) {
      throw new LibrusError('unexpected', 'Not allowed for this account.', 401);
    }
    throw new LibrusError('session', `Session rejected (HTTP ${response.status}).`, response.status);
  }
  if (response.status < 400 && url.startsWith(`${SYNERGIA}/`)) lastActive = Date.now();
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    if (options.lenient && response.status < 400) return {};
    throw new LibrusError('unexpected', `Non-JSON answer (HTTP ${response.status}).`, response.status >= 400 ? response.status : undefined);
  }
  if (response.status >= 400) throw new LibrusError('unexpected', `HTTP ${response.status}.`, response.status);
  if (Array.isArray(data) && options.arrayKey) return { [options.arrayKey]: data };
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    if (options.lenient) return {};
    throw new LibrusError('unexpected', 'Expected a JSON object.');
  }
  return data as Json;
}

async function withSession<T>(run: () => Promise<T>): Promise<T> {
  if (lastActive && Date.now() - lastActive > IDLE_REFRESH_MS) await refresh();
  try {
    return await run();
  } catch (err) {
    if (!(err instanceof LibrusError) || err.kind !== 'session') throw err;
    await recover();
    return run();
  }
}

export function getData(endpoint: string, params?: Record<string, string>): Promise<Json> {
  const query = params
    ? `?${Object.keys(params).map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`).join('&')}`
    : '';
  return withSession(() => request(`${DATA_URL}/${endpoint}${query}`));
}

// The messages subsystem needs its own cookie, set by one visit to
// /wiadomosci3 on top of the Synergia session. "Brak dostępu" in that page
// means the school has not turned the messages module on.
async function bootstrapMessages(): Promise<void> {
  const response = await raw(MESSAGES_BOOTSTRAP_URL);
  retryLater(response.status);
  const text = await body(response);
  checkCaptcha(text);
  if (text.includes('Brak dostępu')) throw new LibrusError('nomessages', 'The messages module is off for this account.');
  messagesReady = true;
}

export function getMessages(path: string, options: RequestOptions = {}): Promise<Json> {
  return withSession(async () => {
    if (!messagesReady) await bootstrapMessages();
    return request(`${MESSAGES_URL}/${path}`, options);
  });
}

// One POST, never retried. `sent`: true = accepted, false = certainly not
// sent, null = no clear answer (it may have gone out).
export async function postMessage(path: string, json: Json): Promise<{ sent: boolean | null; payload: Json }> {
  try {
    // A harmless read first, so a dead session is renewed before the send.
    await getMessages('me');
  } catch {
    return { sent: false, payload: {} };
  }
  try {
    return { sent: true, payload: await request(`${MESSAGES_URL}/${path}`, { method: 'POST', json, lenient: true }) };
  } catch (err) {
    const e = err instanceof LibrusError ? err : null;
    const refused = e !== null && (e.kind === 'session' || (e.status !== undefined && e.status >= 400 && e.status < 500));
    return { sent: refused ? false : null, payload: {} };
  }
}

export async function logout(): Promise<void> {
  try {
    await raw(LOGOUT_URL);
  } catch {
    // The local data is removed either way.
  }
  try {
    (NativeModules.Networking as { clearCookies?: (cb: () => void) => void } | undefined)?.clearCookies?.(() => {});
  } catch {
    // Not available on this platform.
  }
  setCredentials(null);
}
