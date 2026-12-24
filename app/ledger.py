import os
import secrets
import sqlite3
import uuid
from datetime import datetime, timedelta
from urllib.parse import quote
from zoneinfo import ZoneInfo

from app.db import stamp
from app.money import MAX_CHECKOUT_CENTS, MIN_CHECKOUT_CENTS, compute_totals, format_money, line_amount_cents
from app.textutil import (
    CATEGORIES,
    CATEGORY_LABELS,
    LINE_KINDS,
    PRIORITIES,
    STATUSES,
    acceptable_ntfy_topic,
    acceptable_password,
    acceptable_resend,
    acceptable_webhook,
    checkout_url,
    clean_text,
    day_bounds,
    hash_password,
    password_matches,
    safe_email,
    safe_next_path,
    secret_tail,
    stripe_mode,
)

SUMMARY = """
select j.id, j.number, j.title, j.category, j.status, j.priority, j.scheduled_start,
       j.total_cents, j.is_sample, j.customer_id, c.name as customer_name,
       coalesce((select sum(amount_cents) from payments p where p.job_id = j.id and p.status = 'succeeded'), 0) as paid_cents
from jobs j
join customers c on c.id = j.customer_id
"""


def shop(conn: sqlite3.Connection) -> sqlite3.Row:
    return conn.execute("select * from shop where id = 1").fetchone()


def list_customers(conn, search=""):
    query = clean_text(search, 80)
    if query:
        like = f"%{query.lower()}%"
        return conn.execute(
            """select * from customers
               where lower(name) like ? or lower(email) like ? or lower(phone) like ?
               order by name limit 100""",
            (like, like, like),
        ).fetchall()
    return conn.execute("select * from customers order by name limit 100").fetchall()


def get_customer(conn, customer_id):
    return conn.execute("select * from customers where id = ?", (customer_id,)).fetchone()


def save_customer(conn, customer_id, fields):
    name = clean_text(fields.get("name"), 120)
    if not name:
        return False
    conn.execute(
        """update customers set name = ?, phone = ?, email = ?, address_line = ?, city = ?, region = ?,
           postal_code = ?, notes = ?, updated_at = ? where id = ?""",
        (
            name,
            clean_text(fields.get("phone"), 40),
            clean_text(fields.get("email"), 254),
            clean_text(fields.get("address_line"), 160),
            clean_text(fields.get("city"), 80),
            clean_text(fields.get("region"), 40),
            clean_text(fields.get("postal_code"), 20),
            clean_text(fields.get("notes"), 2000),
            stamp(),
            customer_id,
        ),
    )
    return True


def create_customer(conn, name, phone="", email="", address_line="", notes=""):
    cleaned = clean_text(name, 120)
    if not cleaned:
        return None
    customer_id = str(uuid.uuid4())
    moment = stamp()
    conn.execute(
        """insert into customers (id, name, phone, email, address_line, notes, created_at, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?)""",
        (customer_id, cleaned, clean_text(phone, 40), clean_text(email, 254), clean_text(address_line, 300), clean_text(notes, 2000), moment, moment),
    )
    return customer_id


def delete_customer(conn, customer_id):
    cur = conn.execute("delete from customers where id = ?", (customer_id,))
    return cur.rowcount > 0


def list_jobs(conn, category="", status="", search=""):
    category = category if category in CATEGORIES else ""
    status = status if status in STATUSES else ""
    query = clean_text(search, 80).lower()
    like = f"%{query}%" if query else ""
    return conn.execute(
        f"""{SUMMARY}
            where (? = '' or j.category = ?)
              and (? = '' or j.status = ?)
              and (? = '' or lower(j.title) like ? or lower(j.number) like ? or lower(c.name) like ?)
            order by j.updated_at desc limit 100""",
        (category, category, status, status, like, like, like, like),
    ).fetchall()


def jobs_for_customer(conn, customer_id):
    return conn.execute(f"{SUMMARY} where j.customer_id = ? order by j.updated_at desc limit 50", (customer_id,)).fetchall()


def today_board(conn):
    start, end = day_bounds()
    scheduled = conn.execute(
        f"{SUMMARY} where j.scheduled_start >= ? and j.scheduled_start < ? and j.status <> 'cancelled' order by j.scheduled_start limit 20",
        (start, end),
    ).fetchall()
    due = conn.execute(
        f"""{SUMMARY}
            where j.status <> 'cancelled' and j.total_cents > coalesce((select sum(amount_cents) from payments p where p.job_id = j.id and p.status = 'succeeded'), 0)
            order by j.updated_at desc limit 12"""
    ).fetchall()
    open_jobs = conn.execute(
        f"""{SUMMARY}
            where j.status in ('inquiry', 'scheduled', 'in_progress')
            order by j.scheduled_start is null, j.scheduled_start, j.updated_at desc limit 12"""
    ).fetchall()
    return scheduled, due, open_jobs


def recent_payments(conn):
    return conn.execute(
        """select p.id, p.job_id, j.number, j.title, p.amount_cents, p.method, p.status, p.received_at
           from payments p join jobs j on j.id = p.job_id
           order by p.created_at desc limit 40"""
    ).fetchall()


def get_job(conn, job_id):
    job = conn.execute(
        f"{SUMMARY.replace('select', 'select j.description, j.service_address, j.customer_note, j.invoice_number, j.discount_cents, j.tax_rate_bps, j.tax_labor, c.email as customer_email,', 1)} where j.id = ?",
        (job_id,),
    ).fetchone()
    if not job:
        return None
    lines = conn.execute(
        "select * from job_lines where job_id = ? order by sort_order, created_at",
        (job_id,),
    ).fetchall()
    notes = conn.execute("select * from job_notes where job_id = ? order by created_at desc", (job_id,)).fetchall()
    events = conn.execute("select * from job_events where job_id = ? order by created_at desc", (job_id,)).fetchall()
    payments = conn.execute("select * from payments where job_id = ? order by created_at desc", (job_id,)).fetchall()
    return job, lines, notes, events, payments


def create_job(conn, customer_id, title, category, description, service_address, status, priority, scheduled, customer_note, source):
    if not get_customer(conn, customer_id):
        return None
    title = clean_text(title, 140)
    if not title or category not in CATEGORIES or status not in STATUSES or priority not in PRIORITIES:
        return None
    row = conn.execute("select next_job_number, job_prefix, tax_rate_bps, tax_labor from shop where id = 1").fetchone()
    conn.execute("update shop set next_job_number = next_job_number + 1, updated_at = ? where id = 1", (stamp(),))
    job_id = str(uuid.uuid4())
    moment = stamp()
    conn.execute(
        """insert into jobs (
             id, number, customer_id, title, category, description, service_address, status, priority,
             scheduled_start, tax_rate_bps, tax_labor, customer_note, source, created_at, updated_at
           ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            job_id,
            f"{row['job_prefix']}{row['next_job_number']}",
            customer_id,
            title,
            category,
            clean_text(description, 4000),
            clean_text(service_address, 300),
            status,
            priority,
            scheduled,
            row["tax_rate_bps"],
            row["tax_labor"],
            clean_text(customer_note, 1000),
            source,
            moment,
            moment,
        ),
    )
    add_event(conn, job_id, "Inquiry arrived from the website." if source == "contact" else "Job opened.")
    return job_id


def update_job(conn, job_id, fields):
    job = conn.execute("select id from jobs where id = ?", (job_id,)).fetchone()
    if not job:
        return False
    title = clean_text(fields.get("title"), 140)
    category = fields.get("category") or ""
    priority = fields.get("priority") or ""
    if not title or category not in CATEGORIES or priority not in PRIORITIES:
        return False
    try:
        tax = int(round(float(fields.get("tax_percent") or 0) * 100))
    except ValueError:
        return False
    if tax < 0 or tax > 2000:
        return False
    from app.money import dollars_to_cents

    discount = dollars_to_cents(str(fields.get("discount") or "0"))
    if discount is None:
        return False
    conn.execute(
        """update jobs set title = ?, category = ?, description = ?, service_address = ?, priority = ?,
           scheduled_start = ?, customer_note = ?, discount_cents = ?, tax_labor = ?, tax_rate_bps = ?, updated_at = ?
           where id = ?""",
        (
            title,
            category,
            clean_text(fields.get("description"), 4000),
            clean_text(fields.get("service_address"), 300),
            priority,
            fields.get("scheduled") or None,
            clean_text(fields.get("customer_note"), 1000),
            min(discount, MAX_CHECKOUT_CENTS),
            1 if fields.get("tax_labor") else 0,
            tax,
            stamp(),
            job_id,
        ),
    )
    recalc(conn, job_id)
    add_event(conn, job_id, "Updated the job.")
    return True


def set_status(conn, job_id, status):
    job = conn.execute("select status from jobs where id = ?", (job_id,)).fetchone()
    if not job or status not in STATUSES or status == job["status"]:
        return False
    completed = stamp() if status in {"completed", "invoiced", "paid"} else None
    if status in {"completed", "invoiced", "paid"}:
        conn.execute(
            "update jobs set status = ?, completed_at = coalesce(completed_at, ?), updated_at = ? where id = ?",
            (status, completed, stamp(), job_id),
        )
    else:
        conn.execute("update jobs set status = ?, completed_at = null, updated_at = ? where id = ?", (status, stamp(), job_id))
    if status in {"invoiced", "paid"}:
        ensure_invoice(conn, job_id)
    sync_paid(conn, job_id)
    add_event(conn, job_id, f"Status set to {status.replace('_', ' ')}.")
    return True


def add_line(conn, job_id, kind, description, quantity, unit_price):
    if kind not in LINE_KINDS:
        return False
    description = clean_text(description, 200)
    if not description or not conn.execute("select id from jobs where id = ?", (job_id,)).fetchone():
        return False
    count = conn.execute("select count(*) as n from job_lines where job_id = ?", (job_id,)).fetchone()["n"]
    if count >= 40:
        return False
    order = conn.execute("select coalesce(max(sort_order), 0) + 1 as n from job_lines where job_id = ?", (job_id,)).fetchone()["n"]
    conn.execute(
        "insert into job_lines (id, job_id, kind, description, quantity, unit_price_cents, sort_order, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)",
        (str(uuid.uuid4()), job_id, kind, description, quantity, unit_price, order, stamp()),
    )
    recalc(conn, job_id)
    add_event(conn, job_id, f"Added {description}.")
    return True


def delete_line(conn, job_id, line_id):
    cur = conn.execute("delete from job_lines where id = ? and job_id = ?", (line_id, job_id))
    if not cur.rowcount:
        return False
    recalc(conn, job_id)
    add_event(conn, job_id, "Removed a line.")
    return True


def add_note(conn, job_id, body):
    text = clean_text(body, 2000)
    if not text:
        return False
    count = conn.execute("select count(*) as n from job_notes where job_id = ?", (job_id,)).fetchone()["n"]
    if count >= 40:
        return False
    conn.execute("insert into job_notes (id, job_id, body, created_at) values (?, ?, ?, ?)", (str(uuid.uuid4()), job_id, text, stamp()))
    add_event(conn, job_id, "Added an internal note.")
    return True


def delete_job(conn, job_id):
    cur = conn.execute("delete from jobs where id = ?", (job_id,))
    return cur.rowcount > 0


def record_payment(conn, job_id, amount, method, note):
    if method not in {"cash", "check", "other"} or not isinstance(amount, int) or amount < 1 or amount > MAX_CHECKOUT_CENTS:
        return False
    job = conn.execute("select status from jobs where id = ?", (job_id,)).fetchone()
    if not job or job["status"] == "cancelled":
        return False
    ensure_invoice(conn, job_id)
    conn.execute(
        "insert into payments (id, job_id, amount_cents, method, status, note, received_at, created_at) values (?, ?, ?, ?, 'succeeded', ?, ?, ?)",
        (str(uuid.uuid4()), job_id, amount, method, clean_text(note, 500), stamp(), stamp()),
    )
    sync_paid(conn, job_id)
    add_event(conn, job_id, f"Recorded a {method} payment of {format_money(amount)}.")
    return True


def refund_payment(conn, job_id, payment_id):
    payment = conn.execute(
        "select * from payments where id = ? and job_id = ?",
        (payment_id, job_id),
    ).fetchone()
    if not payment or payment["status"] != "succeeded":
        return "missing"
    if payment["method"] == "stripe":
        client = stripe_client(conn)
        if client is None or not payment["stripe_payment_intent_id"]:
            return "stripe"
        try:
            client.Refund.create(payment_intent=payment["stripe_payment_intent_id"], amount=payment["amount_cents"], idempotency_key=f"refund-{payment['id']}")
        except Exception:
            return "stripe"
    conn.execute("update payments set status = 'refunded', refunded_at = ? where id = ? and status = 'succeeded'", (stamp(), payment["id"]))
    sync_paid(conn, job_id)
    add_event(conn, job_id, f"Refunded a {payment['method']} payment of {format_money(payment['amount_cents'])}.")
    return "ok"


def ensure_pay_link(conn, job_id):
    if not conn.execute("select id from jobs where id = ?", (job_id,)).fetchone():
        return None
    existing = conn.execute(
        "select token from pay_links where job_id = ? and expires_at > ? order by created_at desc limit 1",
        (job_id, stamp()),
    ).fetchone()
    if existing:
        return existing["token"]
    token = secrets.token_hex(32)
    expires = (datetime.now(tz=ZoneInfo("UTC")) + timedelta(days=180)).strftime("%Y-%m-%d %H:%M:%S")
    conn.execute(
        "insert into pay_links (token, job_id, created_at, expires_at) values (?, ?, ?, ?)",
        (token, job_id, stamp(), expires),
    )
    add_event(conn, job_id, "Created a customer pay link.")
    return token


def current_pay_link(conn, job_id):
    row = conn.execute(
        "select token from pay_links where job_id = ? and expires_at > ? order by created_at desc limit 1",
        (job_id, stamp()),
    ).fetchone()
    return row["token"] if row else None


def public_bill(conn, token):
    if len(token) != 64:
        return None
    row = conn.execute(
        """select j.id, j.number, j.invoice_number, j.title, j.customer_note, j.status, j.total_cents, j.is_sample,
                  c.name as customer_name, s.business_name, l.expires_at
           from pay_links l
           join jobs j on j.id = l.job_id
           join customers c on c.id = j.customer_id
           join shop s on s.id = 1
           where l.token = ?""",
        (token,),
    ).fetchone()
    if not row:
        return None
    lines = conn.execute("select description, quantity, unit_price_cents from job_lines where job_id = ? order by sort_order", (row["id"],)).fetchall()
    paid = conn.execute(
        "select coalesce(sum(amount_cents), 0) as paid from payments where job_id = ? and status = 'succeeded'",
        (row["id"],),
    ).fetchone()["paid"]
    prepared = []
    for line in lines:
        try:
            amount = line_amount_cents(str(line["quantity"]), int(line["unit_price_cents"]))
        except ValueError:
            amount = 0
        prepared.append({"description": line["description"], "quantity": line["quantity"], "amount_cents": amount})
    expired = (row["expires_at"] or "") <= stamp()
    total = int(row["total_cents"] or 0)
    return {
        "expired": expired,
        "title": row["title"],
        "number": row["number"],
        "invoice_number": row["invoice_number"],
        "customer_name": row["customer_name"],
        "customer_note": row["customer_note"],
        "business_name": row["business_name"] or "Odd Job Rob",
        "status": row["status"],
        "total_cents": total,
        "paid_cents": int(paid or 0),
        "due_cents": max(0, total - int(paid or 0)),
        "is_sample": bool(row["is_sample"]),
        "job_id": row["id"],
        "lines": prepared,
    }


def start_checkout(conn, job_id, origin, return_path):
    if stripe_mode(secret_value(conn, "STRIPE_SECRET_KEY")) == "off":
        return {"error": "stripe-off"}
    job = conn.execute(
        f"{SUMMARY.replace('select', 'select c.email as customer_email, j.invoice_number,', 1)} where j.id = ?",
        (job_id,),
    ).fetchone()
    if not job or job["status"] == "cancelled":
        return {"error": "invalid"}
    due = max(0, int(job["total_cents"]) - int(job["paid_cents"]))
    if due <= 0:
        return {"error": "nothing-due"}
    if due < MIN_CHECKOUT_CENTS:
        return {"error": "too-small"}
    if due > MAX_CHECKOUT_CENTS:
        return {"error": "too-large"}
    cutoff = (datetime.now(tz=ZoneInfo("UTC")) - timedelta(hours=23)).strftime("%Y-%m-%d %H:%M:%S")
    existing = conn.execute(
        """select id, checkout_url from payments
           where job_id = ? and method = 'stripe' and status = 'pending' and amount_cents = ?
             and checkout_url is not null and created_at > ?
           order by created_at desc limit 1""",
        (job_id, due, cutoff),
    ).fetchone()
    if existing and checkout_url(existing["checkout_url"] or ""):
        return {"url": checkout_url(existing["checkout_url"])}
    if existing:
        conn.execute("update payments set status = 'failed' where id = ? and status = 'pending'", (existing["id"],))
    ensure_invoice(conn, job_id)
    fresh = conn.execute("select invoice_number, number, title from jobs where id = ?", (job_id,)).fetchone()
    payment_id = str(uuid.uuid4())
    conn.execute(
        "insert into payments (id, job_id, amount_cents, method, status, created_at) values (?, ?, ?, 'stripe', 'pending', ?)",
        (payment_id, job_id, due, stamp()),
    )
    client = stripe_client(conn)
    if client is None:
        conn.execute("update payments set status = 'failed' where id = ?", (payment_id,))
        return {"error": "stripe-off"}
    email = safe_email(job["customer_email"] or "")
    name = f"{fresh['invoice_number'] or fresh['number']} {fresh['title']}".strip()[:120]
    back = safe_next_path(return_path) or "/"
    params = {
        "mode": "payment",
        "client_reference_id": job_id,
        "line_items": [{"quantity": 1, "price_data": {"currency": "usd", "unit_amount": due, "product_data": {"name": name}}}],
        "metadata": {"job_id": job_id, "payment_id": payment_id, "job_number": fresh["number"]},
        "success_url": f"{origin}/stripe/return?session_id={{CHECKOUT_SESSION_ID}}&next={quote(back, safe='')}",
        "cancel_url": f"{origin}{back}?notice=card-cancelled",
    }
    if email:
        params["customer_email"] = email
    try:
        session = client.checkout.Session.create(**params, idempotency_key=payment_id)
    except Exception:
        conn.execute("update payments set status = 'failed' where id = ?", (payment_id,))
        return {"error": "stripe-error"}
    url = checkout_url(session.url or "")
    if not url or not session.id:
        conn.execute("update payments set status = 'failed' where id = ?", (payment_id,))
        return {"error": "stripe-error"}
    conn.execute(
        "update payments set stripe_checkout_session_id = ?, checkout_url = ? where id = ?",
        (session.id[:255], url, payment_id),
    )
    add_event(conn, job_id, f"Started a card checkout for {format_money(due)}.")
    return {"url": url}


def confirm_checkout(conn, session_id):
    if not session_id.startswith("cs_") or len(session_id) > 255:
        return "missing"
    client = stripe_client(conn)
    if client is None:
        return "off"
    try:
        session = client.checkout.Session.retrieve(session_id)
    except Exception:
        return "pending"
    return apply_checkout(conn, session)


def apply_checkout(conn, session):
    session_id = str(getattr(session, "id", "") or session.get("id") or "")
    metadata = getattr(session, "metadata", None) or session.get("metadata") or {}
    payment_id = metadata.get("payment_id") or ""
    payment = None
    if payment_id:
        payment = conn.execute("select * from payments where id = ?", (payment_id,)).fetchone()
    if payment is None and session_id:
        payment = conn.execute("select * from payments where stripe_checkout_session_id = ?", (session_id,)).fetchone()
    if payment is None:
        return "missing"
    saved = payment["stripe_checkout_session_id"]
    if saved and session_id and saved != session_id:
        return "mismatch"
    status = getattr(session, "payment_status", None) or session.get("payment_status")
    if status != "paid":
        return "pending"
    amount = int(payment["amount_cents"])
    reported = getattr(session, "amount_total", None)
    if reported is None and isinstance(session, dict):
        reported = session.get("amount_total")
    if reported is not None and int(reported) != amount:
        conn.execute("update payments set note = ? where id = ? and status = 'pending'", ("Amount from Stripe did not match this charge.", payment["id"]))
        add_event(conn, payment["job_id"], "Stripe reported a different amount than the ledger. The charge was left pending.")
        return "mismatch"
    if payment["status"] == "succeeded":
        return "paid"
    intent = getattr(session, "payment_intent", None)
    if isinstance(session, dict):
        intent = session.get("payment_intent")
    if isinstance(intent, dict):
        intent = intent.get("id")
    intent = str(intent)[:255] if intent else None
    cur = conn.execute(
        """update payments set status = 'succeeded', received_at = coalesce(received_at, ?),
           stripe_payment_intent_id = coalesce(?, stripe_payment_intent_id),
           stripe_checkout_session_id = coalesce(stripe_checkout_session_id, ?)
           where id = ? and status = 'pending'""",
        (stamp(), intent, session_id[:255], payment["id"]),
    )
    if cur.rowcount == 0 and payment["status"] != "succeeded":
        return "pending"
    sync_paid(conn, payment["job_id"])
    add_event(conn, payment["job_id"], f"Stripe collected {format_money(amount)}.")
    return "paid"


def close_checkout(conn, session_id):
    payment = conn.execute("select * from payments where stripe_checkout_session_id = ?", (session_id,)).fetchone()
    if not payment or payment["status"] != "pending":
        return
    conn.execute("update payments set status = 'failed' where id = ? and status = 'pending'", (payment["id"],))
    add_event(conn, payment["job_id"], "The card checkout was closed before payment.")


def delete_samples(conn):
    conn.execute("delete from jobs where is_sample = 1")
    conn.execute("delete from customers where is_sample = 1")


def recent_inquiries(conn) -> int:
    cutoff = (datetime.now(tz=ZoneInfo("UTC")) - timedelta(hours=1)).strftime("%Y-%m-%d %H:%M:%S")
    return conn.execute("select count(*) as n from jobs where source = 'contact' and created_at > ?", (cutoff,)).fetchone()["n"]


def save_profile(conn, fields):
    name = clean_text(fields.get("business_name"), 120)
    if not name:
        return False
    try:
        tax = int(round(float(fields.get("tax_percent") or 0) * 100))
    except ValueError:
        return False
    if tax < 0 or tax > 2000:
        return False
    conn.execute(
        """update shop set business_name = ?, phone = ?, email = ?, address = ?, service_area = ?,
           tax_rate_bps = ?, tax_labor = ?, updated_at = ? where id = 1""",
        (
            name,
            clean_text(fields.get("phone"), 40),
            clean_text(fields.get("email"), 254),
            clean_text(fields.get("address"), 300),
            clean_text(fields.get("service_area"), 160),
            tax,
            1 if fields.get("tax_labor") else 0,
            stamp(),
        ),
    )
    return True


def save_photo(conn, data: bytes, mime: str):
    conn.execute("update shop set photo = ?, photo_type = ?, updated_at = ? where id = 1", (data, mime, stamp()))


def clear_photo(conn):
    conn.execute("update shop set photo = null, photo_type = null, updated_at = ? where id = 1", (stamp(),))


def secret_value(conn, name: str) -> str:
    row = conn.execute("select value from app_secrets where name = ?", (name,)).fetchone()
    if row and row["value"].strip():
        return row["value"].strip()
    return os.environ.get(name, "").strip()


def connection_status(conn):
    def source(name):
        row = conn.execute("select value from app_secrets where name = ?", (name,)).fetchone()
        if row and row["value"].strip():
            return "saved", row["value"].strip()
        env = os.environ.get(name, "").strip()
        if env:
            return "environment", env
        return "none", ""

    password_source, _ = source("ADMIN_PASSWORD")
    stripe_source, stripe_key = source("STRIPE_SECRET_KEY")
    webhook_source, webhook = source("STRIPE_WEBHOOK_SECRET")
    resend_source, resend = source("RESEND_API_KEY")
    from_source, from_address = source("RESEND_FROM")
    ntfy_source, ntfy_topic = source("NTFY_TOPIC")
    mode = stripe_mode(stripe_key)
    return {
        "password": password_source,
        "stripe": stripe_source,
        "stripe_mode": mode,
        "stripe_tail": secret_tail(stripe_key) if mode != "off" else "",
        "webhook": webhook_source,
        "webhook_tail": secret_tail(webhook) if acceptable_webhook(webhook) else "",
        "resend": resend_source,
        "resend_tail": secret_tail(resend) if acceptable_resend(resend) else "",
        "resend_from": from_source,
        "from_address": from_address if safe_email(from_address) else "",
        "ntfy": ntfy_source,
        "ntfy_tail": secret_tail(ntfy_topic) if acceptable_ntfy_topic(ntfy_topic) else "",
    }


def password_configured(conn) -> bool:
    return secret_value(conn, "ADMIN_PASSWORD") != ""


def check_password(conn, password: str) -> str:
    row = conn.execute("select value from app_secrets where name = 'ADMIN_PASSWORD'").fetchone()
    if row and row["value"]:
        return "ok" if password_matches(password, row["value"]) else "bad"
    expected = os.environ.get("ADMIN_PASSWORD", "").strip()
    if not expected:
        return "unset"
    return "ok" if hmac_equal(password, expected) else "bad"


def hmac_equal(left: str, right: str) -> bool:
    import hashlib
    import hmac

    return hmac.compare_digest(hashlib.sha256(left.encode()).digest(), hashlib.sha256(right.encode()).digest())


def save_connections(conn, fields) -> str:
    password = (fields.get("password") or "").strip()
    confirm = (fields.get("confirm") or "").strip()
    stripe_key = (fields.get("stripe_secret_key") or "").strip()
    webhook = (fields.get("stripe_webhook_secret") or "").strip()
    resend = (fields.get("resend_api_key") or "").strip()
    from_address = (fields.get("resend_from") or "").strip()
    ntfy_topic = (fields.get("ntfy_topic") or "").strip()
    if fields.get("clear_password") and password:
        return "invalid"
    if fields.get("clear_stripe") and stripe_key:
        return "invalid"
    if fields.get("clear_webhook") and webhook:
        return "invalid"
    if fields.get("clear_resend") and resend:
        return "invalid"
    if fields.get("clear_ntfy") and ntfy_topic:
        return "invalid"
    if password or confirm:
        if password != confirm:
            return "mismatch"
        if not acceptable_password(password):
            return "invalid"
    if stripe_key and stripe_mode(stripe_key) == "off":
        return "invalid"
    if webhook and not acceptable_webhook(webhook):
        return "invalid"
    if resend and not acceptable_resend(resend):
        return "invalid"
    if from_address and not safe_email(from_address):
        return "invalid"
    if ntfy_topic and not acceptable_ntfy_topic(ntfy_topic):
        return "invalid"
    current = connection_status(conn)["from_address"]
    if password:
        put_secret(conn, "ADMIN_PASSWORD", hash_password(password))
    elif fields.get("clear_password"):
        conn.execute("delete from app_secrets where name = 'ADMIN_PASSWORD'")
    if stripe_key:
        put_secret(conn, "STRIPE_SECRET_KEY", stripe_key)
    elif fields.get("clear_stripe"):
        conn.execute("delete from app_secrets where name = 'STRIPE_SECRET_KEY'")
    if webhook:
        put_secret(conn, "STRIPE_WEBHOOK_SECRET", webhook)
    elif fields.get("clear_webhook"):
        conn.execute("delete from app_secrets where name = 'STRIPE_WEBHOOK_SECRET'")
    if resend:
        put_secret(conn, "RESEND_API_KEY", resend)
    elif fields.get("clear_resend"):
        conn.execute("delete from app_secrets where name = 'RESEND_API_KEY'")
    if from_address != current:
        if from_address:
            put_secret(conn, "RESEND_FROM", from_address)
        else:
            conn.execute("delete from app_secrets where name = 'RESEND_FROM'")
    if ntfy_topic:
        put_secret(conn, "NTFY_TOPIC", ntfy_topic)
    elif fields.get("clear_ntfy"):
        conn.execute("delete from app_secrets where name = 'NTFY_TOPIC'")
    return "ok"


def claim_password(conn, password: str) -> str:
    cutoff = (datetime.now(tz=ZoneInfo("UTC")) - timedelta(hours=1)).strftime("%Y-%m-%d %H:%M:%S")
    count = conn.execute("select count(*) as n from auth_attempts where kind = 'setup' and created_at > ?", (cutoff,)).fetchone()["n"]
    if count >= 8:
        return "limited"
    conn.execute("insert into auth_attempts (id, kind, created_at) values (?, 'setup', ?)", (str(uuid.uuid4()), stamp()))
    old = (datetime.now(tz=ZoneInfo("UTC")) - timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S")
    conn.execute("delete from auth_attempts where created_at < ?", (old,))
    if os.environ.get("ADMIN_PASSWORD", "").strip():
        return "taken"
    if conn.execute("select name from app_secrets where name = 'ADMIN_PASSWORD'").fetchone():
        return "taken"
    put_secret(conn, "ADMIN_PASSWORD", hash_password(password.strip()))
    return "ok"


def put_secret(conn, name, value):
    conn.execute(
        "insert into app_secrets (name, value, updated_at) values (?, ?, ?) on conflict(name) do update set value = excluded.value, updated_at = excluded.updated_at",
        (name, value, stamp()),
    )


def stripe_client(conn):
    key = secret_value(conn, "STRIPE_SECRET_KEY")
    if stripe_mode(key) == "off":
        return None
    import stripe

    stripe.api_key = key
    return stripe


def mail_ready(conn) -> bool:
    return acceptable_resend(secret_value(conn, "RESEND_API_KEY")) and bool(safe_email(secret_value(conn, "RESEND_FROM")))


def notify_request(conn, name, phone, email, category, message, address, number) -> bool:
    topic = secret_value(conn, "NTFY_TOPIC")
    if not acceptable_ntfy_topic(topic):
        return False
    import urllib.request
    from urllib.parse import quote

    lines = [number, name, CATEGORY_LABELS.get(category, category)]
    if phone:
        lines.append(f"Phone: {phone}")
    if email:
        lines.append(f"Email: {email}")
    if address:
        lines.append(f"Where: {address}")
    lines.append(message)
    body = "\n".join(lines).encode()[:3500]
    request = urllib.request.Request(
        f"https://ntfy.sh/{quote(topic, safe='')}",
        data=body,
        headers={"Title": "New request", "Content-Type": "text/plain; charset=utf-8"},
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            return 200 <= response.status < 300
    except Exception:
        return False


def send_email(conn, to: str, subject: str, text: str) -> bool:
    key = secret_value(conn, "RESEND_API_KEY")
    sender = secret_value(conn, "RESEND_FROM")
    if not acceptable_resend(key) or not safe_email(sender):
        return False
    import json
    import urllib.request

    body = json.dumps({"from": sender, "to": [to], "subject": subject, "text": text}).encode()
    request = urllib.request.Request(
        "https://api.resend.com/emails",
        data=body,
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return 200 <= response.status < 300
    except Exception:
        return False


def start_session(conn) -> str:
    token = secrets.token_hex(32)
    digest = __import__("hashlib").sha256(token.encode()).hexdigest()
    expires = (datetime.now(tz=ZoneInfo("UTC")) + timedelta(days=30)).strftime("%Y-%m-%d %H:%M:%S")
    conn.execute("insert into sessions (token_hash, created_at, expires_at) values (?, ?, ?)", (digest, stamp(), expires))
    conn.execute("delete from sessions where expires_at < ?", (stamp(),))
    return token


def session_ok(conn, token: str | None) -> bool:
    if not token or len(token) < 32:
        return False
    digest = __import__("hashlib").sha256(token.encode()).hexdigest()
    row = conn.execute("select expires_at from sessions where token_hash = ?", (digest,)).fetchone()
    return bool(row and row["expires_at"] > stamp())


def end_session(conn, token: str | None):
    if not token:
        return
    digest = __import__("hashlib").sha256(token.encode()).hexdigest()
    conn.execute("delete from sessions where token_hash = ?", (digest,))


def recalc(conn, job_id):
    job = conn.execute("select tax_rate_bps, tax_labor, discount_cents from jobs where id = ?", (job_id,)).fetchone()
    if not job:
        return
    lines = conn.execute("select kind, quantity, unit_price_cents from job_lines where job_id = ?", (job_id,)).fetchall()
    totals = compute_totals(
        [{"kind": line["kind"], "quantity": line["quantity"], "unit_price_cents": int(line["unit_price_cents"])} for line in lines],
        int(job["tax_rate_bps"]),
        bool(job["tax_labor"]),
        int(job["discount_cents"]),
    )
    conn.execute(
        "update jobs set subtotal_cents = ?, tax_cents = ?, discount_cents = ?, total_cents = ?, updated_at = ? where id = ?",
        (totals["subtotal_cents"], totals["tax_cents"], totals["discount_cents"], totals["total_cents"], stamp(), job_id),
    )
    sync_paid(conn, job_id)


def sync_paid(conn, job_id):
    job = conn.execute("select status, total_cents from jobs where id = ?", (job_id,)).fetchone()
    if not job or job["status"] == "cancelled":
        return
    paid = conn.execute(
        "select coalesce(sum(amount_cents), 0) as paid from payments where job_id = ? and status = 'succeeded'",
        (job_id,),
    ).fetchone()["paid"]
    total = int(job["total_cents"] or 0)
    if total > 0 and paid >= total:
        ensure_invoice(conn, job_id)
        conn.execute(
            "update jobs set status = 'paid', completed_at = coalesce(completed_at, ?), updated_at = ? where id = ? and status <> 'cancelled'",
            (stamp(), stamp(), job_id),
        )
        return
    if job["status"] == "paid" and paid < total:
        conn.execute("update jobs set status = 'invoiced', updated_at = ? where id = ?", (stamp(), job_id))


def ensure_invoice(conn, job_id):
    row = conn.execute("select invoice_number from jobs where id = ?", (job_id,)).fetchone()
    if not row or row["invoice_number"]:
        return
    shop_row = conn.execute("select next_invoice_number, invoice_prefix from shop where id = 1").fetchone()
    conn.execute("update shop set next_invoice_number = next_invoice_number + 1 where id = 1")
    conn.execute(
        "update jobs set invoice_number = ? where id = ? and invoice_number is null",
        (f"{shop_row['invoice_prefix']}{shop_row['next_invoice_number']}", job_id),
    )


def add_event(conn, job_id, message):
    conn.execute(
        "insert into job_events (id, job_id, message, created_at) values (?, ?, ?, ?)",
        (str(uuid.uuid4()), job_id, clean_text(message, 500), stamp()),
    )
