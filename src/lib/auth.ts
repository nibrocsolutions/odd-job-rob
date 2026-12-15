import { createHash, randomBytes } from "node:crypto";
import { getIdentity } from "../../cursor/identity.js";
import { sql } from "./db";
import { passwordsMatch } from "./password";
import { matchOfficePassword, officePasswordConfigured } from "./settings";

export { passwordsMatch };

const COOKIE = "ojr_session";
const MONTH_SECONDS = 60 * 60 * 24 * 30;

type Person = {
  verified: true;
  kind: "person";
  stage?: string;
  name?: string;
};

export type OfficeGate =
  | { ok: true; via: "identity" | "session"; name: string; preview: boolean; simulated: boolean }
  | { ok: false };

export async function passwordConfigured(): Promise<boolean> {
  return officePasswordConfigured();
}

export async function checkOfficePassword(password: string): Promise<"ok" | "bad" | "unset"> {
  return matchOfficePassword(password);
}

export function publishedApp(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

function isSimulated(value: unknown): boolean {
  return typeof value === "object" && value !== null && (value as { simulated?: unknown }).simulated === true;
}

function isPerson(value: unknown): value is Person {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return record.verified === true && record.kind === "person";
}

export async function officeOpen(request: Request): Promise<OfficeGate> {
  const identity = await getIdentity(request);
  const simulated = isSimulated(identity);
  const devPreview = simulated && process.env.NODE_ENV !== "production";
  if (isPerson(identity) && devPreview) {
    const name = typeof identity.name === "string" && identity.name.trim() ? identity.name.trim() : "Signed in";
    return {
      ok: true,
      via: "identity",
      name,
      preview: identity.stage === "preview",
      simulated: true,
    };
  }
  const token = readCookie(request, COOKIE);
  if (!token || token.length < 32) return { ok: false };
  const hash = createHash("sha256").update(token).digest("hex");
  const rows = await sql<{ expires_at: string | Date }>(
    "select expires_at from sessions where token_hash = $1",
    [hash],
  );
  const expires = rows[0]?.expires_at ? new Date(rows[0].expires_at) : null;
  if (!expires || Number.isNaN(expires.getTime()) || expires.getTime() <= Date.now()) return { ok: false };
  return { ok: true, via: "session", name: "Office", preview: false, simulated: false };
}

export async function startSession(): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(token).digest("hex");
  const expires = new Date(Date.now() + MONTH_SECONDS * 1000).toISOString();
  await sql("insert into sessions (token_hash, expires_at) values ($1, $2)", [hash, expires]);
  await sql("delete from sessions where expires_at < now()");
  return token;
}

export function sessionCookie(token: string, secure: boolean): string {
  const parts = [`${COOKIE}=${token}`, "HttpOnly", "SameSite=Lax", "Path=/", `Max-Age=${MONTH_SECONDS}`];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(secure: boolean): string {
  const parts = [`${COOKIE}=`, "HttpOnly", "SameSite=Lax", "Path=/", "Max-Age=0"];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export async function endSession(request: Request): Promise<void> {
  const token = readCookie(request, COOKIE);
  if (!token) return;
  const hash = createHash("sha256").update(token).digest("hex");
  await sql("delete from sessions where token_hash = $1", [hash]);
}

export function cookieSecure(request: Request): boolean {
  if (publishedApp()) return true;
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded === "https") return true;
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return rest.join("=");
      }
    }
  }
  return null;
}

export async function requestFromHeaders(): Promise<Request> {
  const { headers } = await import("next/headers");
  return new Request("https://app.local/", { headers: await headers() });
}
