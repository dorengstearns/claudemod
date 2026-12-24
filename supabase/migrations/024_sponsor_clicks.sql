-- Migration 024: Outbound click tracking for native site sponsorships

create table if not exists public.sponsor_clicks (
  id            uuid primary key default gen_random_uuid(),
  sponsor_slug  text not null,
  placement     text not null default 'site',
  visitor_hash  text,
  is_bot        boolean not null default false,
  user_agent    text,
  referer       text,
  created_at    timestamptz not null default now()
);

create index if not exists sponsor_clicks_slug_created_idx
  on public.sponsor_clicks (sponsor_slug, created_at desc);

-- Strict RLS: only service_role reads/writes click telemetry.
alter table public.sponsor_clicks enable row level security;
