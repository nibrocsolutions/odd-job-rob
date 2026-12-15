create table shop (
  id integer primary key check (id = 1),
  business_name text not null,
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  service_area text not null default '',
  timezone text not null default 'America/New_York',
  tax_rate_bps integer not null default 0 check (tax_rate_bps >= 0 and tax_rate_bps <= 2000),
  tax_labor boolean not null default true,
  job_prefix text not null default 'OJR-',
  invoice_prefix text not null default 'INV-',
  next_job_number integer not null default 1001,
  next_invoice_number integer not null default 1001,
  photo bytea,
  photo_type text,
  updated_at timestamptz not null default now()
);

insert into shop (id, business_name, timezone)
values (1, 'Odd Job Rob', 'America/New_York');

create table customers (
  id text primary key,
  name text not null,
  phone text not null default '',
  email text not null default '',
  address_line text not null default '',
  city text not null default '',
  region text not null default '',
  postal_code text not null default '',
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table jobs (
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
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  tax_rate_bps integer not null default 0,
  tax_labor boolean not null default true,
  discount_cents integer not null default 0,
  subtotal_cents integer not null default 0,
  tax_cents integer not null default 0,
  total_cents integer not null default 0,
  customer_note text not null default '',
  source text not null default 'office',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  check (category in ('software', 'hvac', 'fixtures', 'wifi', 'household', 'other')),
  check (status in ('inquiry', 'scheduled', 'in_progress', 'completed', 'invoiced', 'paid', 'cancelled')),
  check (priority in ('low', 'normal', 'urgent')),
  check (discount_cents >= 0),
  check (subtotal_cents >= 0 and tax_cents >= 0 and total_cents >= 0)
);

create index jobs_customer on jobs (customer_id);
create index jobs_status on jobs (status);
create index jobs_schedule on jobs (scheduled_start);

create table job_lines (
  id text primary key,
  job_id text not null references jobs (id) on delete cascade,
  kind text not null check (kind in ('labor', 'material', 'other')),
  description text not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index job_lines_job on job_lines (job_id);

create table job_notes (
  id text primary key,
  job_id text not null references jobs (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index job_notes_job on job_notes (job_id);

create table job_events (
  id text primary key,
  job_id text not null references jobs (id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

create index job_events_job on job_events (job_id);

create table payments (
  id text primary key,
  job_id text not null references jobs (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  method text not null check (method in ('stripe', 'cash', 'check', 'other')),
  status text not null check (status in ('pending', 'succeeded', 'failed', 'refunded')),
  note text not null default '',
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text,
  checkout_url text,
  received_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);

create index payments_job on payments (job_id);

create table pay_links (
  token text primary key,
  job_id text not null references jobs (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index pay_links_job on pay_links (job_id);

create table sessions (
  token_hash text primary key,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

insert into customers (id, name, phone, email, address_line, city, region, postal_code, notes, is_sample)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'Elena Marsh (sample)',
    '555-0100',
    'elena.marsh.sample@example.com',
    '18 Harbor Street',
    'Sampletown',
    'NC',
    '00000',
    'Sample customer. Safe to delete.',
    true
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'Sam Ortega (sample)',
    '555-0101',
    'sam.ortega.sample@example.com',
    '402 Pine Court',
    'Sampletown',
    'NC',
    '00000',
    'Sample customer. Safe to delete.',
    true
  );

insert into jobs (
  id, number, invoice_number, customer_id, title, category, description, service_address,
  status, priority, scheduled_start, tax_rate_bps, tax_labor, subtotal_cents, tax_cents, total_cents,
  customer_note, source, is_sample
)
values
  (
    '33333333-3333-4333-8333-333333333333',
    'OJR-1001',
    'INV-1001',
    '11111111-1111-4111-8111-111111111111',
    'Refresh the shop website',
    'software',
    'Sample job. A short brochure site with a contact page.',
    '18 Harbor Street, Sampletown',
    'invoiced',
    'normal',
    date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' + interval '14 hours',
    0,
    true,
    25500,
    0,
    25500,
    'Brochure site, one visit to review it together.',
    'office',
    true
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    'OJR-1002',
    null,
    '22222222-2222-4222-8222-222222222222',
    'Replace an outdoor unit capacitor',
    'hvac',
    'Sample job. Capacitor replacement on a residential condenser.',
    '402 Pine Court, Sampletown',
    'scheduled',
    'normal',
    date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' + interval '1 day 9 hours',
    0,
    true,
    11300,
    0,
    11300,
    'Capacitor and the labor to replace it.',
    'office',
    true
  ),
  (
    '55555555-5555-4555-8555-555555555555',
    'OJR-1003',
    null,
    '11111111-1111-4111-8111-111111111111',
    'Hang six framed prints',
    'household',
    'Sample inquiry. Six frames, already on site.',
    '18 Harbor Street, Sampletown',
    'inquiry',
    'low',
    null,
    0,
    true,
    0,
    0,
    0,
    '',
    'office',
    true
  );

insert into job_lines (id, job_id, kind, description, quantity, unit_price_cents, sort_order)
values
  ('aaaaaaa1-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 'labor', 'Site build and review', 3, 8500, 0),
  ('aaaaaaa2-2222-4222-8222-222222222222', '44444444-4444-4444-8444-444444444444', 'labor', 'Service call', 1, 9500, 0),
  ('aaaaaaa3-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444', 'material', 'Run capacitor', 1, 1800, 1);

insert into payments (id, job_id, amount_cents, method, status, note, received_at)
values (
  '66666666-6666-4666-8666-666666666666',
  '33333333-3333-4333-8333-333333333333',
  10000,
  'cash',
  'succeeded',
  'Sample deposit',
  now()
);

insert into job_events (id, job_id, message)
values
  ('bbbbbbb1-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 'Sample: recorded a cash deposit of $100.00.'),
  ('bbbbbbb2-2222-4222-8222-222222222222', '44444444-4444-4444-8444-444444444444', 'Sample: scheduled the capacitor replacement.');

update shop
set next_job_number = 1004, next_invoice_number = 1002
where id = 1;
