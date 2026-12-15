create table app_secrets (
  name text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  check (name in (
    'ADMIN_PASSWORD',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'RESEND_API_KEY',
    'RESEND_FROM'
  )),
  check (char_length(value) between 1 and 500)
);

create table auth_attempts (
  id text primary key,
  kind text not null,
  created_at timestamptz not null default now(),
  check (kind in ('setup'))
);

create index auth_attempts_recent on auth_attempts (kind, created_at);
