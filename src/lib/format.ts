const TIME_ZONE = "America/New_York";

export function formatMoney(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(safe / 100);
}

export function formatQty(value: string | number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
}

export function formatWhen(value: Date | string | null | undefined, timeZone = TIME_ZONE): string {
  if (!value) return "Not scheduled";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Not scheduled";
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatDay(value: Date | string, timeZone = TIME_ZONE): string {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(date);
}

export function zonedInputToDate(value: string, timeZone = TIME_ZONE): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const corrected = new Date(utcGuess.getTime() - tzOffsetMs(utcGuess, timeZone));
  return new Date(utcGuess.getTime() - tzOffsetMs(corrected, timeZone));
}

export function dateToZonedInput(value: Date | string | null, timeZone = TIME_ZONE): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const map = zonedParts(date, timeZone);
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

export function zonedDayRange(anchor: Date, timeZone = TIME_ZONE): { start: Date; end: Date } {
  const map = zonedParts(anchor, timeZone);
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const start = zonedInputToDate(`${map.year}-${map.month}-${map.day}T00:00`, timeZone);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const nextValue = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}T00:00`;
  const end = zonedInputToDate(nextValue, timeZone);
  if (!start || !end) {
    const fallback = new Date(anchor);
    fallback.setHours(0, 0, 0, 0);
    return { start: fallback, end: new Date(fallback.getTime() + 86_400_000) };
  }
  return { start, end };
}

export function cleanText(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim()
    .slice(0, max);
}

export function safeEmail(value: string): string {
  const email = value.trim();
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) return "";
  if (email.length > 254) return "";
  return email;
}

export function telHref(phone: string): string | null {
  const trimmed = phone.trim();
  if (!/^[0-9+().\-\s]{7,40}$/.test(trimmed)) return null;
  const compact = trimmed.replace(/[^\d+]/g, "");
  if (compact.replace(/\D/g, "").length < 7) return null;
  return `tel:${compact}`;
}

export function mailHref(email: string): string | null {
  const safe = safeEmail(email);
  return safe ? `mailto:${safe}` : null;
}

export function asIso(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) return value.toISOString();
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1;
}

function zonedParts(date: Date, timeZone: string): Record<string, string> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) map[part.type] = part.value;
  if (map.hour === "24") map.hour = "00";
  return map;
}

function tzOffsetMs(date: Date, timeZone: string): number {
  const map = zonedParts(date, timeZone);
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour),
    Number(map.minute),
    Number(map.second),
  );
  return asUtc - date.getTime();
}
