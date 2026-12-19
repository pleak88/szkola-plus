// Session and transport for Librus Synergia. A port of the request rules of
// MichalZaniewicz/librus-synergia 0.3.36 (MIT): the same URLs, headers and
// status handling. Redirects are followed here one request at a time, as the
// library does: when iOS follows them itself it repeats the first server's
// cookies to the next server, and the login between api.librus.pl and
// synergia.librus.pl then ends without a session. Cookies are kept by iOS.
//
// The password lives only in memory here and in the iOS Keychain (store.tsx).
// Nothing in this file logs credentials, cookies or response bodies.
import { fetch as expoFetch } from 'expo/fetch';
import { NativeModules } from 'react-native';

import { obj, resolveUrl, text as str, type Json } from './parse';

const send = expoFetch as unknown as typeof fetch;
const MAX_REDIRECTS = 10;

const SYNERGIA = 'https://synergia.librus.pl';
const PORTAL_LOGIN_URL = `${SYNERGIA}/loguj/portalRodzina`;
const REFRESH_URL = `${SYNERGIA}/refreshToken`;
const LOGOUT_URL = `${SYNERGIA}/wyloguj`;
const AUTH_URL = 'https://api.librus.pl/OAuth/Authorization?client_id=46';
export const DATA_URL = `${SYNERGIA}/gateway/api/2.0`;
const MESSAGES_BOOTSTRAP_URL = `${SYNERGIA}/wiadomosci3`;
export const MESSAGES_URL = 'https://wiadomosci.librus.pl/api';
const SANDBOX = 'https://sandbox.librus.pl/';
const SANDBOX_URL = `${SANDBOX}index.php`;
const KEY_RE = /singleUseKey=([0-9A-Za-z_-]+)/;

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

// `trail` collects "status host" of every hop, for the error line of a
// failed login (no paths, no parameters).
async function raw(url: string, init: RequestInit = {}, trail?: string[]): Promise<Response> {
  let current = url;
  let options = init;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await send(current, { ...options, redirect: 'manual', signal: controller.signal, headers: { 'User-Agent': USER_AGENT, ...(options.headers as object) } });
    } catch (err) {
      // Host and the system's own words only: no path, no parameters.
      throw new LibrusError('network', `${host(current)}: ${String(err).slice(0, 90)}`);
    } finally {
      clearTimeout(timer);
    }
    trail?.push(`${response.status} ${host(current)}`);
    const location = response.status >= 300 && response.status < 400 ? response.headers.get('Location') : null;
    if (!location) return response;
    current = resolveUrl(current, location);
    // As a browser does: the next request of a redirect is a plain GET.
    if (response.status !== 307 && response.status !== 308) options = {};
  }
  throw new LibrusError('unexpected', 'Too many redirects.');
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

function host(url: string): string {
  return /^https?:\/\/([^/?#]+)/.exec(url)?.[1] ?? '';
}

function join(goTo: string): string {
  if (/^https?:\/\//i.test(goTo)) return goTo;
  return goTo.startsWith('/') ? `https://api.librus.pl${goTo}` : `https://api.librus.pl/OAuth/${goTo}`;
}

// The full login: the portal page (sets the API-side cookies), the login
// form POST, then the address Librus sends back, which ends on Synergia with
// the session cookie set. Confirmed by one read of `Me`.
export async function login(username: string, password: string): Promise<void> {
  const portal = await raw(PORTAL_LOGIN_URL);
  retryLater(portal.status);
  await body(portal);

  const form = `action=login&login=${encodeURIComponent(username)}&pass=${encodeURIComponent(password)}`;
  const posted = await raw(AUTH_URL, { method: 'POST', headers: LOGIN_HEADERS, body: form });
  const answer = await body(posted);
  retryLater(posted.status);
  checkCaptcha(answer);
  let goTo: unknown;
  let said = '';
  try {
    const parsed = JSON.parse(answer.replace(/^﻿/, '')) as Json;
    goTo = parsed.goTo;
    // Librus's own words about a refused login (its error codes and text).
    said = JSON.stringify(parsed.errors ?? Object.keys(parsed)).slice(0, 160);
  } catch {
    // The step, status and type only: never the body, which may repeat the login.
    throw new LibrusError('unexpected', `form HTTP ${posted.status} ${posted.headers.get('Content-Type') ?? ''}; portal HTTP ${portal.status}`, posted.status);
  }
  if (typeof goTo !== 'string' || !goTo) throw new LibrusError('credentials', `form HTTP ${posted.status} ${said}`);

  const trail: string[] = [];
  checkCaptcha(await body(await raw(join(goTo), {}, trail)));

  const me = await raw(`${DATA_URL}/Me`);
  retryLater(me.status);
  if (me.status !== 200) throw new LibrusError('unexpected', `Me HTTP ${me.status}; goTo ${trail.join(' > ')}`, me.status);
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
  if (response.status >= 400) throw new LibrusError('unexpected', `HTTP ${response.status} ${str(obj(data).Code)}`, response.status);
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

export function postData(endpoint: string): Promise<Json> {
  return withSession(() => request(`${DATA_URL}/${endpoint}`, { method: 'POST', lenient: true }));
}

// The messages subsystem needs its own cookie, set by one visit to
// /wiadomosci3 on top of the Synergia session. "Brak dostępu" in that page
// means the school has not turned the messages module on.
async function bootstrapMessages(): Promise<void> {
  const response = await raw(MESSAGES_BOOTSTRAP_URL);
  retryLater(response.status);
  const text = await body(response);
  checkCaptcha(text);
  if (text.includes('Brak dostępu')) throw new LibrusError('nomessages', `Brak dostepu on the messages page (HTTP ${response.status} ${host(response.url || '')}).`);
  messagesReady = true;
}

// Forgets every cookie on the phone (nothing is sent to Librus).
function clearCookies(): Promise<void> {
  return new Promise((done) => {
    try {
      const net = NativeModules.Networking as { clearCookies?: (cb: () => void) => void } | undefined;
      if (!net?.clearCookies) return done();
      net.clearCookies(() => done());
      setTimeout(done, 2000);
    } catch {
      done();
    }
  });
}

// One bootstrap at a time, shared by the requests that wait for it.
//
// "Brak dostępu" is what the page also says when the Synergia web session is
// gone while the data API still answers. That is the state after every
// relaunch: iOS keeps the API's lasting cookie but drops the web session's.
// A login on top of the leftover cookies did not bring the session back
// (seen on the phone, 2026-12-18/19), a login on a clean slate does - it is
// what the first sign-in is. So: forget the cookies, sign in, ask again;
// once per ten minutes at most.
let cleanLoginAt = 0;
let preparing: Promise<void> | null = null;

async function prepare(): Promise<void> {
  try {
    await bootstrapMessages();
  } catch (err) {
    const denied = err instanceof LibrusError && err.kind === 'nomessages';
    if (!denied || !credentials || Date.now() - cleanLoginAt < 10 * 60 * 1000) throw err;
    cleanLoginAt = Date.now();
    await clearCookies();
    try {
      await login(credentials.username, credentials.password);
    } catch (again) {
      // The messages stay unavailable; the reason says which step failed.
      throw new LibrusError('nomessages', `clean login failed: ${again instanceof Error ? again.message : ''}`.slice(0, 110));
    }
    await bootstrapMessages();
  }
}

function prepareMessages(): Promise<void> {
  preparing ??= prepare().finally(() => {
    preparing = null;
  });
  return preparing;
}

export function getMessages(path: string, options: RequestOptions = {}): Promise<Json> {
  return withSession(async () => {
    if (!messagesReady) await prepareMessages();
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

const sleep = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

async function fileFrom(response: Response): Promise<Uint8Array | null> {
  if (response.status !== 200 || (response.headers.get('Content-Type') ?? '').includes('text/html')) return null;
  const r = response as Response & { bytes?: () => Promise<Uint8Array> };
  try {
    return r.bytes ? await r.bytes() : new Uint8Array(await response.arrayBuffer());
  } catch {
    throw new LibrusError('network', 'The file was cut off.');
  }
}

// The sandbox's key flow, as its own page does it: open the page, ask
// CSCheckKey until the file is ready, then CSDownload. null = the sandbox
// gave up on this key (a fresh link may work).
async function keyFile(link: string, key: string): Promise<Uint8Array | null> {
  const headers = { Referer: link };
  await body(await raw(link, { headers }));
  for (let attempt = 0; attempt < 15; attempt++) {
    const checked = await raw(`${SANDBOX_URL}?action=CSCheckKey`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `singleUseKey=${key}`,
    });
    let status: unknown;
    try {
      status = (JSON.parse(await body(checked)) as Json).status;
    } catch {
      status = undefined;
    }
    if (status === 'ready') {
      const file = await fileFrom(await raw(`${SANDBOX_URL}?action=CSDownload&singleUseKey=${key}`, { headers }));
      if (!file) throw new LibrusError('unexpected', 'The sandbox said ready but sent no file.');
      return file;
    }
    if (status !== 'not_downloaded_yet') return null;
    if (attempt < 14) await sleep(attempt < 3 ? 3 : 10);
  }
  throw new LibrusError('unexpected', 'The file was not ready in time.');
}

// One attachment of a message the user has already opened. Librus gives a
// link to its file sandbox; only an https://sandbox.librus.pl/ link is
// followed. The sandbox asks to wait 5 s and then 10 s between tries.
export async function downloadMessageAttachment(attachmentId: string, messageId: string): Promise<Uint8Array> {
  for (let round = 0; round < 3; round++) {
    const payload = await getMessages(`attachments/${encodeURIComponent(attachmentId)}/messages/${encodeURIComponent(messageId)}`);
    const link = str(obj(payload.data).downloadLink);
    if (!link.startsWith(SANDBOX)) throw new LibrusError('unexpected', 'No download link inside the sandbox.');
    let key = KEY_RE.exec(link)?.[1];
    let keyLink = link;
    if (!key) {
      const headers = { Referer: link };
      await body(await raw(link, { headers }));
      for (let attempt = 0; attempt < 5 && !key; attempt++) {
        const response = await raw(`${link}/get`, { headers });
        const file = await fileFrom(response);
        if (file) return file;
        // iOS follows a redirect itself: the key is then in the final address
        // or in the page it leads to.
        key = (KEY_RE.exec(response.url) ?? KEY_RE.exec(await body(response)))?.[1];
        if (!key && attempt < 4) await sleep(attempt === 0 ? 5 : 10);
      }
      if (!key) throw new LibrusError('unexpected', 'The file was not ready in time.');
      keyLink = `${SANDBOX_URL}?action=CSTryToDownload&singleUseKey=${key}`;
    }
    const file = await keyFile(keyLink, key);
    if (file) return file;
    await sleep(2);
  }
  throw new LibrusError('unexpected', 'The sandbox could not prepare the file.');
}

export async function logout(): Promise<void> {
  try {
    await raw(LOGOUT_URL);
  } catch {
    // The local data is removed either way.
  }
  await clearCookies();
  setCredentials(null);
}
