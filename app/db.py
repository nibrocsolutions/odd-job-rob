import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(os.environ.get("OJR_DATA", ROOT / "data"))

SCHEMA = """
create table if not exists shop (
  id integer primary key check (id = 1),
  business_name text not null,
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  service_area text not null default '',
  timezone text not null default 'America/New_York',
  tax_rate_bps integer not null default 0,
  tax_labor integer not null default 1,
  job_prefix text not null default 'OJR-',
  invoice_prefix text not null default 'INV-',
  next_job_number integer not null default 1001,
  next_invoice_number integer not null default 1001,
  photo blob,
  photo_type text,
  updated_at text not null
);

create table if not exists customers (
  id text primary key,
  name text not null,
  phone text not null default '',
  email text not null default '',
  address_line text not null default '',
  city text not null default '',
  region text not null default '',
  postal_code text not null default '',
  notes text not null default '',
  is_sample integer not null default 0,
  created_at text not null,
  updated_at text not null
);

create table if not exists jobs (
  id text primary key,
  number text not null unique,
  invoice_number text unique,
  customer_id text not null references customers (id) on delete cascade,
  title text not null,
  category text not null,
  description text not null default '',
  service_address text not null default '',
  status text not null,
  priority text not null default 'normal',
  scheduled_start text,
  tax_rate_bps integer not null default 0,
  tax_labor integer not null default 1,
  discount_cents integer not null default 0,
  subtotal_cents integer not null default 0,
  tax_cents integer not null default 0,
  total_cents integer not null default 0,
  customer_note text not null default '',
  source text not null default 'office',
  is_sample integer not null default 0,
  created_at text not null,
  updated_at text not null,
  completed_at text
);

create table if not exists job_lines (
  id text primary key,
  job_id text not null references jobs (id) on delete cascade,
  kind text not null,
  description text not null,
  quantity text not null,
  unit_price_cents integer not null,
  sort_order integer not null default 0,
  created_at text not null
);

create table if not exists job_notes (
  id text primary key,
  job_id text not null references jobs (id) on delete cascade,
  body text not null,
  created_at text not null
);

create table if not exists job_events (
  id text primary key,
  job_id text not null references jobs (id) on delete cascade,
  message text not null,
  created_at text not null
);

create table if not exists payments (
  id text primary key,
  job_id text not null references jobs (id) on delete cascade,
  amount_cents integer not null,
  method text not null,
  status text not null,
  note text not null default '',
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text,
  checkout_url text,
  received_at text,
  refunded_at text,
  created_at text not null
);

create table if not exists pay_links (
  token text primary key,
  job_id text not null references jobs (id) on delete cascade,
  created_at text not null,
  expires_at text not null
);

create table if not exists sessions (
  token_hash text primary key,
  created_at text not null,
  expires_at text not null
);

create table if not exists app_secrets (
  name text primary key,
  value text not null,
  updated_at text not null
);

create table if not exists auth_attempts (
  id text primary key,
  kind text not null,
  created_at text not null
);
"""


def stamp(moment: datetime | None = None) -> str:
    current = moment or datetime.now(tz=ZoneInfo("UTC"))
    return current.astimezone(ZoneInfo("UTC")).strftime("%Y-%m-%d %H:%M:%S")


def connect() -> sqlite3.Connection:
    DATA.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DATA / "shop.sqlite", timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("pragma foreign_keys = on")
    return conn


def init() -> None:
    with db() as conn:
        conn.executescript(SCHEMA)
        existing = conn.execute("select id from shop where id = 1").fetchone()
        if existing:
            return
        moment = stamp()
        conn.execute(
            "insert into shop (id, business_name, timezone, updated_at) values (1, 'Odd Job Rob', 'America/New_York', ?)",
            (moment,),
        )
        _seed(conn, moment)


def _seed(conn: sqlite3.Connection, moment: str) -> None:
    ny = ZoneInfo("America/New_York")
    local = datetime.now(tz=ny)
    today = local.replace(hour=14, minute=0, second=0, microsecond=0)
    tomorrow = (local + timedelta(days=1)).replace(hour=9, minute=0, second=0, microsecond=0)
    conn.execute(
        """insert into customers (id, name, phone, email, address_line, city, region, postal_code, notes, is_sample, created_at, updated_at)
           values (?, ?, ?, ?, ?, 'Sampletown', 'NC', '00000', 'Sample customer. Safe to delete.', 1, ?, ?)""",
        ("11111111-1111-4111-8111-111111111111", "Elena Marsh (sample)", "555-0100", "elena.marsh.sample@example.com", "18 Harbor Street", moment, moment),
    )
    conn.execute(
        """insert into customers (id, name, phone, email, address_line, city, region, postal_code, notes, is_sample, created_at, updated_at)
           values (?, ?, ?, ?, ?, 'Sampletown', 'NC', '00000', 'Sample customer. Safe to delete.', 1, ?, ?)""",
        ("22222222-2222-4222-8222-222222222222", "Sam Ortega (sample)", "555-0101", "sam.ortega.sample@example.com", "402 Pine Court", moment, moment),
    )
    jobs = [
        (
            "33333333-3333-4333-8333-333333333333",
            "OJR-1001",
            "INV-1001",
            "11111111-1111-4111-8111-111111111111",
            "Refresh the shop website",
            "software",
            "Sample job. A short brochure site with a contact page.",
            "18 Harbor Street, Sampletown",
            "invoiced",
            stamp(today),
            25500,
            "Brochure site, one visit to review it together.",
        ),
        (
            "44444444-4444-4444-8444-444444444444",
            "OJR-1002",
            None,
            "22222222-2222-4222-8222-222222222222",
            "Replace an outdoor unit capacitor",
            "hvac",
            "Sample job. Capacitor replacement on a residential condenser.",
            "402 Pine Court, Sampletown",
            "scheduled",
            stamp(tomorrow),
            11300,
            "Capacitor and the labor to replace it.",
        ),
        (
            "55555555-5555-4555-8555-555555555555",
            "OJR-1003",
            None,
            "11111111-1111-4111-8111-111111111111",
            "Hang six framed prints",
            "household",
            "Sample inquiry. Six frames, already on site.",
            "18 Harbor Street, Sampletown",
            "inquiry",
            None,
            0,
            "",
        ),
    ]
    for job in jobs:
        priority = "low" if job[0].startswith("5555") else "normal"
        conn.execute(
            """insert into jobs (
                 id, number, invoice_number, customer_id, title, category, description, service_address,
                 status, priority, scheduled_start, subtotal_cents, total_cents, customer_note, source, is_sample,
                 created_at, updated_at
               ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'office', 1, ?, ?)""",
            (*job[:9], priority, job[9], job[10], job[10], job[11], moment, moment),
        )
    conn.execute(
        "insert into job_lines (id, job_id, kind, description, quantity, unit_price_cents, sort_order, created_at) values (?, ?, 'labor', 'Site build and review', '3.00', 8500, 0, ?)",
        ("aaaaaaa1-1111-4111-8111-111111111111", "33333333-3333-4333-8333-333333333333", moment),
    )
    conn.execute(
        "insert into job_lines (id, job_id, kind, description, quantity, unit_price_cents, sort_order, created_at) values (?, ?, 'labor', 'Service call', '1.00', 9500, 0, ?)",
        ("aaaaaaa2-2222-4222-8222-222222222222", "44444444-4444-4444-8444-444444444444", moment),
    )
    conn.execute(
        "insert into job_lines (id, job_id, kind, description, quantity, unit_price_cents, sort_order, created_at) values (?, ?, 'material', 'Run capacitor', '1.00', 1800, 1, ?)",
        ("aaaaaaa3-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444", moment),
    )
    conn.execute(
        """insert into payments (id, job_id, amount_cents, method, status, note, received_at, created_at)
           values (?, ?, 10000, 'cash', 'succeeded', 'Sample deposit', ?, ?)""",
        ("66666666-6666-4666-8666-666666666666", "33333333-3333-4333-8333-333333333333", moment, moment),
    )
    conn.execute(
        "insert into job_events (id, job_id, message, created_at) values (?, ?, ?, ?)",
        ("bbbbbbb1-1111-4111-8111-111111111111", "33333333-3333-4333-8333-333333333333", "Sample: recorded a cash deposit of $100.00.", moment),
    )
    conn.execute(
        "insert into job_events (id, job_id, message, created_at) values (?, ?, ?, ?)",
        ("bbbbbbb2-2222-4222-8222-222222222222", "44444444-4444-4444-8444-444444444444", "Sample: scheduled the capacitor replacement.", moment),
    )
    conn.execute("update shop set next_job_number = 1004, next_invoice_number = 1002 where id = 1")


@contextmanager
def db():
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
