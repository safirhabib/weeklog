create table if not exists settings (
  id integer primary key check (id = 1),
  timezone text not null default 'America/Edmonton',
  source text not null default 'sample',
  google_email text,
  refresh_token text,
  access_token text,
  access_token_expires_at timestamptz,
  last_sync_at timestamptz,
  last_sync_status text,
  last_sync_error text,
  sample_seeded_at timestamptz
);

insert into settings (id) values (1)
on conflict (id) do nothing;

create table if not exists task_lists (
  id text primary key,
  title text not null,
  source text not null,
  updated_at timestamptz not null default now()
);

create table if not exists tasks (
  id text primary key,
  list_id text not null,
  list_title text not null,
  title text not null,
  notes text,
  status text not null,
  due_date date,
  completed_at timestamptz,
  google_updated_at timestamptz,
  hidden boolean not null default false,
  deleted boolean not null default false,
  first_seen_at timestamptz not null,
  last_seen_at timestamptz not null,
  vanished_at timestamptz,
  source text not null
);

create index if not exists tasks_source_idx on tasks (source);
create index if not exists tasks_due_date_idx on tasks (due_date);

create table if not exists sync_runs (
  id bigserial primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  source text not null,
  ok boolean,
  task_count integer,
  error text
);
