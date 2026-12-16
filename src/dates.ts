const LOCALE = 'pl-PL';

export function parseDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(value);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0));
}

export function longDate(d: Date): string {
  return d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function shortDate(d: Date): string {
  return d.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function weekday(d: Date): string {
  return d.toLocaleDateString(LOCALE, { weekday: 'short' }).replace('.', '');
}

export function clock(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// "09:15" today, "wczoraj", otherwise "12 gru".
export function when(value: string, now = new Date()): string {
  const d = parseDate(value);
  if (!d) return '';
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
  if (days === 0) return value.length > 10 ? clock(d) : 'dziś';
  if (days === 1) return 'wczoraj';
  return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}
