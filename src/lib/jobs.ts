import { randomBytes } from "node:crypto";
import { sql, type Query } from "./db";
import { asBool, asIso, cleanText, formatMoney, safeEmail, zonedDayRange } from "./format";
import { CATEGORIES, PRIORITIES, STATUSES, allowed } from "./labels";
import {
  MAX_CHECKOUT_CENTS,
  MIN_CHECKOUT_CENTS,
  computeTotals,
  lineAmountCents,
  type LineInput,
} from "./money";
import { stripeCheckoutUrl, stripeClient, stripeStatus } from "./stripe";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  addressLine: string;
  city: string;
  region: string;
  postalCode: string;
  notes: string;
  isSample: boolean;
};

export type JobSummary = {
  id: string;
  number: string;
  title: string;
  category: string;
  status: string;
  priority: string;
  scheduledStart: string | null;
  totalCents: number;
  paidCents: number;
  customerName: string;
  isSample: boolean;
};

export type JobLine = {
  id: string;
  kind: string;
  description: string;
  quantity: string;
  unitPriceCents: number;
};

export type JobPayment = {
  id: string;
  amountCents: number;
  method: string;
  status: string;
  note: string;
  receivedAt: string | null;
  stripePaymentIntentId: string | null;
};

export type JobDetail = JobSummary & {
  invoiceNumber: string | null;
  customerId: string;
  customerEmail: string;
  customerPhone: string;
  description: string;
  serviceAddress: string;
  taxRateBps: number;
  taxLabor: boolean;
  discountCents: number;
  subtotalCents: number;
  taxCents: number;
  customerNote: string;
  lines: JobLine[];
  notes: { id: string; body: string; createdAt: string }[];
  events: { id: string; message: string; createdAt: string }[];
  payments: JobPayment[];
  dueCents: number;
};

export type PublicBill = {
  found: true;
  expired: boolean;
  title: string;
  number: string;
  invoiceNumber: string | null;
  customerName: string;
  customerNote: string;
  businessName: string;
  status: string;
  totalCents: number;
  paidCents: number;
  dueCents: number;
  isSample: boolean;
  lines: { description: string; quantity: string; amountCents: number }[];
  jobId: string;
};

type SummaryRow = {
  id: string;
  number: string;
  title: string;
  category: string;
  status: string;
  priority: string;
  scheduled_start: string | Date | null;
  total_cents: number | string;
  paid_cents: number | string;
  customer_name: string;
  is_sample: boolean | string;
};

const SUMMARY_SELECT = `
  select j.id, j.number, j.title, j.category, j.status, j.priority, j.scheduled_start, j.total_cents,
         j.is_sample, c.name as customer_name,
         coalesce((select sum(amount_cents) from payments p where p.job_id = j.id and p.status = 'succeeded'), 0) as paid_cents
  from jobs j
  join customers c on c.id = j.customer_id
`;

function summary(row: SummaryRow): JobSummary {
  const total = Number(row.total_cents) || 0;
  const paid = Number(row.paid_cents) || 0;
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    category: row.category,
    status: row.status,
    priority: row.priority,
    scheduledStart: asIso(row.scheduled_start),
    totalCents: total,
    paidCents: paid,
    customerName: row.customer_name,
    isSample: asBool(row.is_sample),
  };
}

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export async function listCustomers(search = ""): Promise<Customer[]> {
  const pattern = likePattern(search);
  const rows = await sql<Record<string, unknown>>(
    `select id, name, phone, email, address_line, city, region, postal_code, notes, is_sample
     from customers
     where ($1 = '' or name ilike $1 escape '\\' or email ilike $1 escape '\\' or phone ilike $1 escape '\\')
     order by name
     limit 200`,
    [pattern],
  );
  return rows.map(mapCustomer);
}

export async function getCustomer(id: string): Promise<Customer | null> {
  if (!isUuid(id)) return null;
  const rows = await sql<Record<string, unknown>>(
    `select id, name, phone, email, address_line, city, region, postal_code, notes, is_sample
     from customers where id = $1`,
    [id],
  );
  return rows[0] ? mapCustomer(rows[0]) : null;
}

export async function createCustomer(input: {
  name: string;
  phone?: string;
  email?: string;
  addressLine?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  notes?: string;
}): Promise<string | null> {
  const name = cleanText(input.name, 120);
  if (!name) return null;
  const id = crypto.randomUUID();
  await sql(
    `insert into customers (id, name, phone, email, address_line, city, region, postal_code, notes)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      name,
      cleanText(input.phone, 40),
      cleanText(input.email, 254),
      cleanText(input.addressLine, 160),
      cleanText(input.city, 80),
      cleanText(input.region, 40),
      cleanText(input.postalCode, 20),
      cleanText(input.notes, 2000),
    ],
  );
  return id;
}

export async function updateCustomer(id: string, input: {
  name: string;
  phone: string;
  email: string;
  addressLine: string;
  city: string;
  region: string;
  postalCode: string;
  notes: string;
}): Promise<boolean> {
  if (!isUuid(id)) return false;
  const name = cleanText(input.name, 120);
  if (!name) return false;
  const rows = await sql(
    `update customers
     set name = $2, phone = $3, email = $4, address_line = $5, city = $6, region = $7,
         postal_code = $8, notes = $9, updated_at = now()
     where id = $1
     returning id`,
    [
      id,
      name,
      cleanText(input.phone, 40),
      cleanText(input.email, 254),
      cleanText(input.addressLine, 160),
      cleanText(input.city, 80),
      cleanText(input.region, 40),
      cleanText(input.postalCode, 20),
      cleanText(input.notes, 2000),
    ],
  );
  return rows.length > 0;
}

export async function deleteCustomer(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await sql("delete from customers where id = $1 returning id", [id]);
  return rows.length > 0;
}

export async function listJobs(filter: { category?: string; q?: string; status?: string }): Promise<JobSummary[]> {
  const category = filter.category && allowed(filter.category, CATEGORIES) ? filter.category : "";
  const status = filter.status && allowed(filter.status, STATUSES) ? filter.status : "";
  const pattern = likePattern(filter.q ?? "");
  const rows = await sql<SummaryRow>(
    `${SUMMARY_SELECT}
     where ($1 = '' or j.category = $1)
       and ($2 = '' or j.status = $2)
       and ($3 = '' or j.title ilike $3 escape '\\' or j.number ilike $3 escape '\\' or c.name ilike $3 escape '\\')
     order by j.updated_at desc
     limit 100`,
    [category, status, pattern],
  );
  return rows.map(summary);
}

export async function jobsForCustomer(customerId: string): Promise<JobSummary[]> {
  if (!isUuid(customerId)) return [];
  const rows = await sql<SummaryRow>(
    `${SUMMARY_SELECT} where j.customer_id = $1 order by j.updated_at desc limit 50`,
    [customerId],
  );
  return rows.map(summary);
}

export async function todayBoard(): Promise<{
  scheduled: JobSummary[];
  due: JobSummary[];
  open: JobSummary[];
}> {
  const { start, end } = zonedDayRange(new Date());
  const scheduled = await sql<SummaryRow>(
    `${SUMMARY_SELECT}
     where j.scheduled_start >= $1 and j.scheduled_start < $2 and j.status <> 'cancelled'
     order by j.scheduled_start
     limit 20`,
    [start.toISOString(), end.toISOString()],
  );
  const due = await sql<SummaryRow>(
    `${SUMMARY_SELECT}
     where j.status <> 'cancelled'
       and j.total_cents > coalesce((select sum(amount_cents) from payments p where p.job_id = j.id and p.status = 'succeeded'), 0)
     order by j.updated_at desc
     limit 12`,
  );
  const open = await sql<SummaryRow>(
    `${SUMMARY_SELECT}
     where j.status in ('inquiry', 'scheduled', 'in_progress')
     order by j.scheduled_start nulls last, j.updated_at desc
     limit 12`,
  );
  return {
    scheduled: scheduled.map(summary),
    due: due.map(summary),
    open: open.map(summary),
  };
}

export async function recentPayments(): Promise<
  { id: string; jobId: string; jobNumber: string; title: string; amountCents: number; method: string; status: string; receivedAt: string | null }[]
> {
  const rows = await sql<{
    id: string;
    job_id: string;
    number: string;
    title: string;
    amount_cents: number | string;
    method: string;
    status: string;
    received_at: string | Date | null;
  }>(
    `select p.id, p.job_id, j.number, j.title, p.amount_cents, p.method, p.status, p.received_at
     from payments p
     join jobs j on j.id = p.job_id
     order by p.created_at desc
     limit 40`,
  );
  return rows.map((row) => ({
    id: row.id,
    jobId: row.job_id,
    jobNumber: row.number,
    title: row.title,
    amountCents: Number(row.amount_cents) || 0,
    method: row.method,
    status: row.status,
    receivedAt: asIso(row.received_at),
  }));
}

export async function getJob(id: string): Promise<JobDetail | null> {
  if (!isUuid(id)) return null;
  const rows = await sql<Record<string, unknown>>(
    `select j.*, c.name as customer_name, c.email as customer_email, c.phone as customer_phone
     from jobs j
     join customers c on c.id = j.customer_id
     where j.id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  const [lines, notes, events, payments, paidRows] = await Promise.all([
    sql<Record<string, unknown>>(
      `select id, kind, description, quantity::text as quantity, unit_price_cents
       from job_lines where job_id = $1 order by sort_order, created_at`,
      [id],
    ),
    sql<Record<string, unknown>>(
      `select id, body, created_at from job_notes where job_id = $1 order by created_at desc limit 40`,
      [id],
    ),
    sql<Record<string, unknown>>(
      `select id, message, created_at from job_events where job_id = $1 order by created_at desc limit 30`,
      [id],
    ),
    sql<Record<string, unknown>>(
      `select id, amount_cents, method, status, note, received_at, stripe_payment_intent_id
       from payments where job_id = $1 order by created_at desc`,
      [id],
    ),
    sql<{ paid: number | string }>(
      `select coalesce(sum(amount_cents), 0) as paid from payments where job_id = $1 and status = 'succeeded'`,
      [id],
    ),
  ]);
  const total = Number(row.total_cents) || 0;
  const paid = Number(paidRows[0]?.paid) || 0;
  return {
    id: String(row.id),
    number: String(row.number),
    invoiceNumber: row.invoice_number ? String(row.invoice_number) : null,
    customerId: String(row.customer_id),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email ?? ""),
    customerPhone: String(row.customer_phone ?? ""),
    title: String(row.title),
    category: String(row.category),
    status: String(row.status),
    priority: String(row.priority),
    scheduledStart: asIso(row.scheduled_start),
    totalCents: total,
    paidCents: paid,
    dueCents: Math.max(0, total - paid),
    isSample: asBool(row.is_sample),
    description: String(row.description ?? ""),
    serviceAddress: String(row.service_address ?? ""),
    taxRateBps: Number(row.tax_rate_bps) || 0,
    taxLabor: asBool(row.tax_labor),
    discountCents: Number(row.discount_cents) || 0,
    subtotalCents: Number(row.subtotal_cents) || 0,
    taxCents: Number(row.tax_cents) || 0,
    customerNote: String(row.customer_note ?? ""),
    lines: lines.map((line) => ({
      id: String(line.id),
      kind: String(line.kind),
      description: String(line.description),
      quantity: String(line.quantity),
      unitPriceCents: Number(line.unit_price_cents) || 0,
    })),
    notes: notes.map((note) => ({
      id: String(note.id),
      body: String(note.body),
      createdAt: asIso(note.created_at) ?? "",
    })),
    events: events.map((event) => ({
      id: String(event.id),
      message: String(event.message),
      createdAt: asIso(event.created_at) ?? "",
    })),
    payments: payments.map((payment) => ({
      id: String(payment.id),
      amountCents: Number(payment.amount_cents) || 0,
      method: String(payment.method),
      status: String(payment.status),
      note: String(payment.note ?? ""),
      receivedAt: asIso(payment.received_at),
      stripePaymentIntentId: payment.stripe_payment_intent_id ? String(payment.stripe_payment_intent_id) : null,
    })),
  };
}

export async function createJob(input: {
  customerId: string;
  title: string;
  category: string;
  description: string;
  serviceAddress: string;
  status: string;
  priority: string;
  scheduledStart: string | null;
  customerNote: string;
  source: "office" | "contact";
}): Promise<string | null> {
  if (!isUuid(input.customerId)) return null;
  const title = cleanText(input.title, 140);
  if (!title) return null;
  if (!allowed(input.category, CATEGORIES) || !allowed(input.status, STATUSES) || !allowed(input.priority, PRIORITIES)) {
    return null;
  }
  const id = crypto.randomUUID();
  const rows = await sql<{ id: string }>(
    `with nxt as (
       update shop
       set next_job_number = next_job_number + 1, updated_at = now()
       where id = 1
       returning next_job_number - 1 as n, job_prefix, tax_rate_bps, tax_labor
     )
     insert into jobs (
       id, number, customer_id, title, category, description, service_address, status, priority,
       scheduled_start, tax_rate_bps, tax_labor, customer_note, source
     )
     select $1, job_prefix || n, $2, $3, $4, $5, $6, $7, $8, $9, tax_rate_bps, tax_labor, $10, $11
     from nxt
     returning id`,
    [
      id,
      input.customerId,
      title,
      input.category,
      cleanText(input.description, 4000),
      cleanText(input.serviceAddress, 300),
      input.status,
      input.priority,
      input.scheduledStart,
      cleanText(input.customerNote, 1000),
      input.source,
    ],
  );
  if (!rows[0]) return null;
  await addEvent(id, input.source === "contact" ? "Inquiry arrived from the website." : "Job opened.");
  return id;
}

export async function updateJob(id: string, input: {
  title: string;
  category: string;
  description: string;
  serviceAddress: string;
  priority: string;
  scheduledStart: string | null;
  customerNote: string;
  discountCents: number;
  taxLabor: boolean;
  taxRateBps: number;
}): Promise<boolean> {
  const job = await getJob(id);
  if (!job) return false;
  const title = cleanText(input.title, 140);
  if (!title || !allowed(input.category, CATEGORIES) || !allowed(input.priority, PRIORITIES)) return false;
  const tax = Math.min(2000, Math.max(0, Math.trunc(input.taxRateBps)));
  const discount = Math.min(MAX_CHECKOUT_CENTS, Math.max(0, Math.trunc(input.discountCents)));
  await sql(
    `update jobs
     set title = $2, category = $3, description = $4, service_address = $5, priority = $6,
         scheduled_start = $7, customer_note = $8, discount_cents = $9, tax_labor = $10,
         tax_rate_bps = $11, updated_at = now()
     where id = $1`,
    [
      id,
      title,
      input.category,
      cleanText(input.description, 4000),
      cleanText(input.serviceAddress, 300),
      input.priority,
      input.scheduledStart,
      cleanText(input.customerNote, 1000),
      discount,
      input.taxLabor,
      tax,
    ],
  );
  await recalc(id);
  await addEvent(id, "Updated the job.");
  return true;
}

export async function setJobStatus(id: string, status: string): Promise<boolean> {
  const job = await getJob(id);
  if (!job || !allowed(status, STATUSES) || status === job.status) return false;
  await sql(
    `update jobs
     set status = $2,
         completed_at = case
           when $2 in ('completed', 'invoiced', 'paid') then coalesce(completed_at, now())
           else null
         end,
         updated_at = now()
     where id = $1`,
    [id, status],
  );
  if (status === "invoiced" || status === "paid") await ensureInvoice(sql, id);
  await syncPaymentStatus(id);
  await addEvent(id, `Status set to ${status.replaceAll("_", " ")}.`);
  return true;
}

export async function addLine(jobId: string, input: { kind: string; description: string; quantity: string; unitPriceCents: number }): Promise<boolean> {
  if (!isUuid(jobId)) return false;
  if (!allowed(input.kind, ["labor", "material", "other"])) return false;
  const description = cleanText(input.description, 200);
  if (!description) return false;
  const count = await sql<{ n: number | string }>("select count(*)::int as n from job_lines where job_id = $1", [jobId]);
  if (Number(count[0]?.n) >= 40) return false;
  await sql(
    `insert into job_lines (id, job_id, kind, description, quantity, unit_price_cents, sort_order)
     values ($1, $2, $3, $4, $5, $6, (select coalesce(max(sort_order), 0) + 1 from job_lines where job_id = $2))`,
    [crypto.randomUUID(), jobId, input.kind, description, input.quantity, input.unitPriceCents],
  );
  await recalc(jobId);
  await addEvent(jobId, `Added ${description}.`);
  return true;
}

export async function deleteLine(jobId: string, lineId: string): Promise<boolean> {
  if (!isUuid(jobId) || !isUuid(lineId)) return false;
  const rows = await sql("delete from job_lines where id = $1 and job_id = $2 returning id", [lineId, jobId]);
  if (!rows.length) return false;
  await recalc(jobId);
  await addEvent(jobId, "Removed a line.");
  return true;
}

export async function addNote(jobId: string, body: string): Promise<boolean> {
  if (!isUuid(jobId)) return false;
  const text = cleanText(body, 2000);
  if (!text) return false;
  const count = await sql<{ n: number | string }>("select count(*)::int as n from job_notes where job_id = $1", [jobId]);
  if (Number(count[0]?.n) >= 40) return false;
  await sql("insert into job_notes (id, job_id, body) values ($1, $2, $3)", [crypto.randomUUID(), jobId, text]);
  await addEvent(jobId, "Added an internal note.");
  return true;
}

export async function deleteJob(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await sql("delete from jobs where id = $1 returning id", [id]);
  return rows.length > 0;
}

export async function recordManualPayment(jobId: string, amountCents: number, method: string, note: string): Promise<boolean> {
  if (!isUuid(jobId) || !allowed(method, ["cash", "check", "other"])) return false;
  if (!Number.isInteger(amountCents) || amountCents < 1 || amountCents > MAX_CHECKOUT_CENTS) return false;
  const job = await getJob(jobId);
  if (!job || job.status === "cancelled") return false;
  await ensureInvoice(sql, jobId);
  await sql(
    `insert into payments (id, job_id, amount_cents, method, status, note, received_at)
     values ($1, $2, $3, $4, 'succeeded', $5, now())`,
    [crypto.randomUUID(), jobId, amountCents, method, cleanText(note, 500)],
  );
  await syncPaymentStatus(jobId);
  await addEvent(jobId, `Recorded a ${method} payment of ${formatMoney(amountCents)}.`);
  return true;
}

export async function refundPayment(jobId: string, paymentId: string): Promise<"ok" | "missing" | "stripe"> {
  if (!isUuid(jobId) || !isUuid(paymentId)) return "missing";
  const rows = await sql<{
    id: string;
    method: string;
    status: string;
    amount_cents: number | string;
    stripe_payment_intent_id: string | null;
  }>(
    `select id, method, status, amount_cents, stripe_payment_intent_id
     from payments where id = $1 and job_id = $2`,
    [paymentId, jobId],
  );
  const payment = rows[0];
  if (!payment || payment.status !== "succeeded") return "missing";
  if (payment.method === "stripe") {
    const client = await stripeClient();
    if (!client || !payment.stripe_payment_intent_id) return "stripe";
    try {
      await client.refunds.create(
        { payment_intent: payment.stripe_payment_intent_id, amount: Number(payment.amount_cents) },
        { idempotencyKey: `refund-${payment.id}` },
      );
    } catch {
      return "stripe";
    }
  }
  await sql(
    "update payments set status = 'refunded', refunded_at = now() where id = $1 and status = 'succeeded'",
    [payment.id],
  );
  await syncPaymentStatus(jobId);
  await addEvent(jobId, `Refunded a ${payment.method} payment of ${formatMoney(Number(payment.amount_cents))}.`);
  return "ok";
}

export async function ensurePayLink(jobId: string): Promise<string | null> {
  if (!isUuid(jobId)) return null;
  const existing = await sql<{ token: string }>(
    `select token from pay_links where job_id = $1 and expires_at > now() order by created_at desc limit 1`,
    [jobId],
  );
  if (existing[0]?.token) return existing[0].token;
  const token = randomBytes(32).toString("hex");
  await sql(
    `insert into pay_links (token, job_id, expires_at) values ($1, $2, now() + interval '180 days')`,
    [token, jobId],
  );
  await addEvent(jobId, "Created a customer pay link.");
  return token;
}

export async function currentPayLink(jobId: string): Promise<string | null> {
  if (!isUuid(jobId)) return null;
  const rows = await sql<{ token: string }>(
    `select token from pay_links where job_id = $1 and expires_at > now() order by created_at desc limit 1`,
    [jobId],
  );
  return rows[0]?.token ?? null;
}

export async function publicBill(token: string): Promise<PublicBill | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const rows = await sql<Record<string, unknown>>(
    `select j.id, j.number, j.invoice_number, j.title, j.customer_note, j.status, j.total_cents, j.is_sample,
            c.name as customer_name, s.business_name, l.expires_at
     from pay_links l
     join jobs j on j.id = l.job_id
     join customers c on c.id = j.customer_id
     join shop s on s.id = 1
     where l.token = $1`,
    [token],
  );
  const row = rows[0];
  if (!row) return null;
  const lines = await sql<Record<string, unknown>>(
    `select description, quantity::text as quantity, unit_price_cents, kind
     from job_lines where job_id = $1 order by sort_order, created_at`,
    [String(row.id)],
  );
  const paidRows = await sql<{ paid: number | string }>(
    `select coalesce(sum(amount_cents), 0) as paid from payments where job_id = $1 and status = 'succeeded'`,
    [String(row.id)],
  );
  const total = Number(row.total_cents) || 0;
  const paid = Number(paidRows[0]?.paid) || 0;
  const expires = new Date(String(row.expires_at));
  return {
    found: true,
    expired: Number.isNaN(expires.getTime()) || expires.getTime() <= Date.now(),
    title: String(row.title),
    number: String(row.number),
    invoiceNumber: row.invoice_number ? String(row.invoice_number) : null,
    customerName: String(row.customer_name),
    customerNote: String(row.customer_note ?? ""),
    businessName: String(row.business_name || "Odd Job Rob"),
    status: String(row.status),
    totalCents: total,
    paidCents: paid,
    dueCents: Math.max(0, total - paid),
    isSample: asBool(row.is_sample),
    jobId: String(row.id),
    lines: lines.map((line) => ({
      description: String(line.description),
      quantity: String(line.quantity),
      amountCents: safeLineAmount(String(line.quantity), Number(line.unit_price_cents) || 0),
    })),
  };
}

export async function startCardCheckout(
  jobId: string,
  origin: string,
  returnPath: string,
): Promise<{ url: string } | { error: string }> {
  if (!(await stripeStatus()).ok) return { error: "stripe-off" };
  const job = await getJob(jobId);
  if (!job || job.status === "cancelled") return { error: "invalid" };
  const due = job.dueCents;
  if (due <= 0) return { error: "nothing-due" };
  if (due < MIN_CHECKOUT_CENTS) return { error: "too-small" };
  if (due > MAX_CHECKOUT_CENTS) return { error: "too-large" };
  const existing = await sql<{ id: string; checkout_url: string | null }>(
    `select id, checkout_url from payments
     where job_id = $1 and method = 'stripe' and status = 'pending' and amount_cents = $2
       and checkout_url is not null and created_at > now() - interval '23 hours'
     order by created_at desc
     limit 1`,
    [jobId, due],
  );
  const reused = existing[0]?.checkout_url ? stripeCheckoutUrl(existing[0].checkout_url) : null;
  if (reused) return { url: reused };
  if (existing[0]) {
    await sql("update payments set status = 'failed' where id = $1 and status = 'pending'", [existing[0].id]);
  }
  await ensureInvoice(sql, jobId);
  const fresh = await getJob(jobId);
  const paymentId = crypto.randomUUID();
  await sql(
    `insert into payments (id, job_id, amount_cents, method, status) values ($1, $2, $3, 'stripe', 'pending')`,
    [paymentId, jobId, due],
  );
  const client = await stripeClient();
  if (!client) {
    await sql("update payments set status = 'failed' where id = $1", [paymentId]);
    return { error: "stripe-off" };
  }
  const email = safeEmail(job.customerEmail);
  try {
    const session = await client.checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: jobId,
        ...(email ? { customer_email: email } : {}),
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: due,
              product_data: {
                name: `${fresh?.invoiceNumber || job.number} ${job.title}`.trim().slice(0, 120),
              },
            },
          },
        ],
        metadata: { job_id: jobId, payment_id: paymentId, job_number: job.number },
        success_url: `${origin}/api/stripe/return?session_id={CHECKOUT_SESSION_ID}&next=${encodeURIComponent(returnPath)}`,
        cancel_url: `${origin}${returnPath}?notice=card-cancelled`,
      },
      { idempotencyKey: paymentId },
    );
    const url = stripeCheckoutUrl(session.url ?? "");
    if (!url || !session.id) {
      await sql("update payments set status = 'failed' where id = $1", [paymentId]);
      return { error: "stripe-error" };
    }
    await sql(
      `update payments set stripe_checkout_session_id = $1, checkout_url = $2 where id = $3`,
      [session.id.slice(0, 255), url, paymentId],
    );
    await addEvent(jobId, `Started a card checkout for ${formatMoney(due)}.`);
    return { url };
  } catch {
    await sql("update payments set status = 'failed' where id = $1", [paymentId]);
    return { error: "stripe-error" };
  }
}

export async function confirmCheckoutSession(sessionId: string): Promise<"paid" | "pending" | "missing" | "mismatch" | "off"> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId) || sessionId.length > 255) return "missing";
  const client = await stripeClient();
  if (!client) return "off";
  try {
    const session = await client.checkout.sessions.retrieve(sessionId);
    return applyCheckoutSession({
      id: session.id,
      payment_status: session.payment_status,
      amount_total: session.amount_total,
      payment_intent: session.payment_intent,
      metadata: session.metadata,
    });
  } catch {
    return "pending";
  }
}

export async function applyCheckoutSession(session: {
  id?: string | null;
  payment_status?: string | null;
  amount_total?: number | null;
  payment_intent?: string | { id?: string | null } | null;
  metadata?: Record<string, string> | null;
}): Promise<"paid" | "pending" | "missing" | "mismatch"> {
  const sessionId = String(session.id ?? "");
  const paymentId = session.metadata?.payment_id ?? "";
  let rows = paymentId
    ? await sql<PaymentLookup>("select id, job_id, amount_cents, status, stripe_checkout_session_id from payments where id = $1", [
        paymentId,
      ])
    : [];
  if (!rows[0] && sessionId) {
    rows = await sql<PaymentLookup>(
      "select id, job_id, amount_cents, status, stripe_checkout_session_id from payments where stripe_checkout_session_id = $1",
      [sessionId],
    );
  }
  const payment = rows[0];
  if (!payment) return "missing";
  if (payment.stripe_checkout_session_id && sessionId && payment.stripe_checkout_session_id !== sessionId) {
    return "mismatch";
  }
  if (session.payment_status !== "paid") return "pending";
  const amount = Number(payment.amount_cents);
  if (session.amount_total != null && session.amount_total !== amount) {
    await sql("update payments set note = $1 where id = $2 and status = 'pending'", [
      "Amount from Stripe did not match this charge.",
      payment.id,
    ]);
    await addEvent(payment.job_id, "Stripe reported a different amount than the ledger. The charge was left pending.");
    return "mismatch";
  }
  if (payment.status === "succeeded") return "paid";
  const intent = intentId(session.payment_intent);
  const updated = await sql(
    `update payments
     set status = 'succeeded',
         received_at = coalesce(received_at, now()),
         stripe_payment_intent_id = coalesce($1, stripe_payment_intent_id),
         stripe_checkout_session_id = coalesce(stripe_checkout_session_id, $2)
     where id = $3 and status = 'pending'
     returning id`,
    [intent, sessionId.slice(0, 255), payment.id],
  );
  if (!updated.length && payment.status !== "succeeded") return "pending";
  await syncPaymentStatus(payment.job_id);
  await addEvent(payment.job_id, `Stripe collected ${formatMoney(amount)}.`);
  return "paid";
}

export async function closeCheckout(sessionId: string): Promise<void> {
  if (!sessionId) return;
  const rows = await sql<{ id: string; job_id: string; status: string }>(
    "select id, job_id, status from payments where stripe_checkout_session_id = $1",
    [sessionId],
  );
  const payment = rows[0];
  if (!payment || payment.status !== "pending") return;
  await sql("update payments set status = 'failed' where id = $1 and status = 'pending'", [payment.id]);
  await addEvent(payment.job_id, "The card checkout was closed before payment.");
}

export async function deleteSamples(): Promise<void> {
  await sql("delete from customers where is_sample = true");
  await sql("delete from jobs where is_sample = true");
}

export async function countRecentInquiries(): Promise<number> {
  const rows = await sql<{ n: number | string }>(
    "select count(*)::int as n from jobs where source = 'contact' and created_at > now() - interval '1 hour'",
  );
  return Number(rows[0]?.n) || 0;
}

async function recalc(jobId: string): Promise<void> {
  const jobs = await sql<{
    tax_rate_bps: number | string;
    tax_labor: boolean | string;
    discount_cents: number | string;
  }>("select tax_rate_bps, tax_labor, discount_cents from jobs where id = $1", [jobId]);
  const job = jobs[0];
  if (!job) return;
  const lines = await sql<{ kind: string; quantity: string; unit_price_cents: number | string }>(
    "select kind, quantity::text as quantity, unit_price_cents from job_lines where job_id = $1",
    [jobId],
  );
  const inputs: LineInput[] = lines.map((line) => ({
    kind: line.kind,
    quantity: String(line.quantity),
    unitPriceCents: Number(line.unit_price_cents) || 0,
  }));
  const totals = computeTotals(inputs, Number(job.tax_rate_bps) || 0, asBool(job.tax_labor), Number(job.discount_cents) || 0);
  await sql(
    `update jobs
     set subtotal_cents = $2, tax_cents = $3, discount_cents = $4, total_cents = $5, updated_at = now()
     where id = $1`,
    [jobId, totals.subtotalCents, totals.taxCents, totals.discountCents, totals.totalCents],
  );
  await syncPaymentStatus(jobId);
}

async function syncPaymentStatus(jobId: string): Promise<void> {
  const rows = await sql<{ status: string; total_cents: number | string }>(
    "select status, total_cents from jobs where id = $1",
    [jobId],
  );
  const job = rows[0];
  if (!job || job.status === "cancelled") return;
  const paidRows = await sql<{ paid: number | string }>(
    "select coalesce(sum(amount_cents), 0) as paid from payments where job_id = $1 and status = 'succeeded'",
    [jobId],
  );
  const total = Number(job.total_cents) || 0;
  const paid = Number(paidRows[0]?.paid) || 0;
  if (total > 0 && paid >= total) {
    await ensureInvoice(sql, jobId);
    await sql(
      `update jobs
       set status = 'paid', completed_at = coalesce(completed_at, now()), updated_at = now()
       where id = $1 and status <> 'cancelled'`,
      [jobId],
    );
    return;
  }
  if (job.status === "paid" && paid < total) {
    await sql("update jobs set status = 'invoiced', updated_at = now() where id = $1", [jobId]);
  }
}

async function ensureInvoice(query: Query, jobId: string): Promise<void> {
  const existing = await query<{ invoice_number: string | null }>(
    "select invoice_number from jobs where id = $1",
    [jobId],
  );
  if (!existing[0] || existing[0].invoice_number) return;
  const nxt = await query<{ n: number | string; prefix: string }>(
    `update shop
     set next_invoice_number = next_invoice_number + 1
     where id = 1
     returning next_invoice_number - 1 as n, invoice_prefix as prefix`,
  );
  const row = nxt[0];
  if (!row) return;
  await query("update jobs set invoice_number = $1 where id = $2 and invoice_number is null", [
    `${row.prefix}${row.n}`,
    jobId,
  ]);
}

async function addEvent(jobId: string, message: string): Promise<void> {
  await sql("insert into job_events (id, job_id, message) values ($1, $2, $3)", [
    crypto.randomUUID(),
    jobId,
    cleanText(message, 500),
  ]);
}

function mapCustomer(row: Record<string, unknown>): Customer {
  return {
    id: String(row.id),
    name: String(row.name),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    addressLine: String(row.address_line ?? ""),
    city: String(row.city ?? ""),
    region: String(row.region ?? ""),
    postalCode: String(row.postal_code ?? ""),
    notes: String(row.notes ?? ""),
    isSample: asBool(row.is_sample),
  };
}

function likePattern(value: string): string {
  const cleaned = cleanText(value, 80);
  if (!cleaned) return "";
  return `%${cleaned.replace(/[\\%_]/g, "\\$&")}%`;
}

function safeLineAmount(quantity: string, unitPriceCents: number): number {
  try {
    return lineAmountCents(quantity, unitPriceCents);
  } catch {
    return 0;
  }
}

function intentId(value: string | { id?: string | null } | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 255);
  return value.id ? String(value.id).slice(0, 255) : null;
}

type PaymentLookup = {
  id: string;
  job_id: string;
  amount_cents: number | string;
  status: string;
  stripe_checkout_session_id: string | null;
};
