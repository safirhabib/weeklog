create table if not exists report_recipients (
  email text primary key,
  created_at timestamptz not null default now()
);

create table if not exists report_sends (
  id bigserial primary key,
  week_start date not null,
  email text not null,
  kind text not null,
  ok boolean not null,
  error text,
  sent_at timestamptz not null default now()
);

create index if not exists report_sends_week_idx on report_sends (week_start, kind, ok);
