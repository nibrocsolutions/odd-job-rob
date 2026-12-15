import { sql, transaction } from "./db";
import {
  acceptableOfficePassword,
  hashOfficePassword,
  officePasswordMatches,
  passwordsMatch,
} from "./password";
import {
  acceptableFromAddress,
  acceptableResendKey,
  acceptableWebhookSecret,
  secretTail,
  stripeKeyMode,
  type SecretSource,
} from "./secrets";

const PASSWORD = "ADMIN_PASSWORD";
const STRIPE = "STRIPE_SECRET_KEY";
const WEBHOOK = "STRIPE_WEBHOOK_SECRET";
const RESEND = "RESEND_API_KEY";
const FROM = "RESEND_FROM";

const SERVICE_NAMES = [STRIPE, WEBHOOK, RESEND, FROM] as const;
type ServiceName = (typeof SERVICE_NAMES)[number];

export type ConnectionStatus = {
  password: SecretSource;
  stripe: SecretSource;
  stripeMode: "test" | "live" | "off";
  stripeTail: string;
  webhook: SecretSource;
  webhookTail: string;
  resendKey: SecretSource;
  resendTail: string;
  resendFrom: SecretSource;
  fromAddress: string;
};

type Row = { name: string; value: string };

function envValue(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function sourceFor(saved: string, env: string): SecretSource {
  if (saved) return "saved";
  if (env) return "environment";
  return "none";
}

async function rows(): Promise<Map<string, string>> {
  const found = await sql<Row>("select name, value from app_secrets");
  return new Map(found.map((row) => [row.name, row.value]));
}

export async function loadServiceSecret(name: ServiceName): Promise<string> {
  const found = await sql<Row>("select value from app_secrets where name = $1", [name]);
  const saved = found[0]?.value?.trim() ?? "";
  if (saved) return saved;
  return envValue(name);
}

export async function connectionStatus(): Promise<ConnectionStatus> {
  const saved = await rows();
  const stripeSaved = saved.get(STRIPE)?.trim() ?? "";
  const stripeEnv = envValue(STRIPE);
  const stripe = stripeSaved || stripeEnv;
  const webhookSaved = saved.get(WEBHOOK)?.trim() ?? "";
  const webhookEnv = envValue(WEBHOOK);
  const webhook = webhookSaved || webhookEnv;
  const resendSaved = saved.get(RESEND)?.trim() ?? "";
  const resendEnv = envValue(RESEND);
  const resend = resendSaved || resendEnv;
  const fromSaved = saved.get(FROM)?.trim() ?? "";
  const fromEnv = envValue(FROM);
  const from = fromSaved || fromEnv;
  return {
    password: sourceFor(saved.get(PASSWORD)?.trim() ?? "", envValue(PASSWORD)),
    stripe: sourceFor(stripeSaved, stripeEnv),
    stripeMode: stripeKeyMode(stripe),
    stripeTail: stripeKeyMode(stripe) === "off" ? "" : secretTail(stripe),
    webhook: sourceFor(webhookSaved, webhookEnv),
    webhookTail: acceptableWebhookSecret(webhook) ? secretTail(webhook) : "",
    resendKey: sourceFor(resendSaved, resendEnv),
    resendTail: acceptableResendKey(resend) ? secretTail(resend) : "",
    resendFrom: sourceFor(fromSaved, fromEnv),
    fromAddress: acceptableFromAddress(from) ? from : "",
  };
}

export async function officePasswordConfigured(): Promise<boolean> {
  const found = await sql<Row>("select value from app_secrets where name = $1", [PASSWORD]);
  if ((found[0]?.value ?? "") !== "") return true;
  return envValue(PASSWORD) !== "";
}

export async function matchOfficePassword(password: string): Promise<"ok" | "bad" | "unset"> {
  const found = await sql<Row>("select value from app_secrets where name = $1", [PASSWORD]);
  const saved = found[0]?.value ?? "";
  if (saved) return officePasswordMatches(password, saved) ? "ok" : "bad";
  const expected = envValue(PASSWORD);
  if (!expected) return "unset";
  return passwordsMatch(password, expected) ? "ok" : "bad";
}

export type ConnectionInput = {
  password: string;
  confirm: string;
  clearPassword: boolean;
  stripeKey: string;
  clearStripe: boolean;
  webhookSecret: string;
  clearWebhook: boolean;
  resendKey: string;
  clearResend: boolean;
  fromAddress: string;
};

export async function saveConnections(input: ConnectionInput): Promise<"ok" | "invalid" | "mismatch"> {
  const password = input.password.trim();
  const confirm = input.confirm.trim();
  const stripeKey = input.stripeKey.trim();
  const webhookSecret = input.webhookSecret.trim();
  const resendKey = input.resendKey.trim();
  const fromAddress = input.fromAddress.trim();
  if (input.clearPassword && password) return "invalid";
  if (input.clearStripe && stripeKey) return "invalid";
  if (input.clearWebhook && webhookSecret) return "invalid";
  if (input.clearResend && resendKey) return "invalid";
  if (password || confirm) {
    if (password !== confirm) return "mismatch";
    if (!acceptableOfficePassword(password)) return "invalid";
  }
  if (stripeKey && stripeKeyMode(stripeKey) === "off") return "invalid";
  if (webhookSecret && !acceptableWebhookSecret(webhookSecret)) return "invalid";
  if (resendKey && !acceptableResendKey(resendKey)) return "invalid";
  if (fromAddress && !acceptableFromAddress(fromAddress)) return "invalid";

  const current = await connectionStatus();
  const fromUnchanged = fromAddress === current.fromAddress;
  const passwordHash = password ? hashOfficePassword(password) : "";

  await transaction(async (query) => {
    if (passwordHash) await put(query, PASSWORD, passwordHash);
    else if (input.clearPassword) await remove(query, PASSWORD);
    if (stripeKey) await put(query, STRIPE, stripeKey);
    else if (input.clearStripe) await remove(query, STRIPE);
    if (webhookSecret) await put(query, WEBHOOK, webhookSecret);
    else if (input.clearWebhook) await remove(query, WEBHOOK);
    if (resendKey) await put(query, RESEND, resendKey);
    else if (input.clearResend) await remove(query, RESEND);
    if (!fromUnchanged) {
      if (fromAddress) await put(query, FROM, fromAddress);
      else await remove(query, FROM);
    }
  });
  return "ok";
}

async function put(
  query: (text: string, params?: unknown[]) => Promise<unknown>,
  name: string,
  value: string,
): Promise<void> {
  await query(
    `insert into app_secrets (name, value, updated_at) values ($1, $2, now())
     on conflict (name) do update set value = excluded.value, updated_at = now()`,
    [name, value],
  );
}

async function remove(
  query: (text: string, params?: unknown[]) => Promise<unknown>,
  name: string,
): Promise<void> {
  await query("delete from app_secrets where name = $1", [name]);
}

export async function claimOfficePassword(password: string): Promise<"ok" | "taken" | "limited"> {
  const limited = await setupLimited();
  if (limited) return "limited";
  await sql("insert into auth_attempts (id, kind) values ($1, 'setup')", [crypto.randomUUID()]);
  await sql("delete from auth_attempts where created_at < now() - interval '1 day'");
  if (envValue(PASSWORD)) return "taken";
  const hash = hashOfficePassword(password.trim());
  try {
    const inserted = await sql<{ name: string }>(
      `insert into app_secrets (name, value)
       select $1, $2
       where not exists (select 1 from app_secrets where name = $1)
       returning name`,
      [PASSWORD, hash],
    );
    return inserted.length === 1 ? "ok" : "taken";
  } catch {
    return "taken";
  }
}

async function setupLimited(): Promise<boolean> {
  const found = await sql<{ n: string }>(
    "select count(*)::text as n from auth_attempts where kind = 'setup' and created_at > now() - interval '1 hour'",
  );
  return Number(found[0]?.n ?? 0) >= 8;
}
