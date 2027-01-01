begin;
-- =====================================================================
-- 0028 — Brand Roadmap leads: everyone who fills the free roadmap form on elmamsflow.com/brand-roadmap.
--  * Rows are written only by the server (/api/roadmap, service role). Nobody writes them from the browser.
--  * Only the team members who manage clients (owner; manager by default) can read them. Clients never see them.
--  * Leads are never deleted from the app; a lead that asks to be forgotten is removed by the owner in Supabase.
-- Additive: nothing existing is changed or removed.
-- =====================================================================

create table if not exists public.roadmap_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  first_name text not null check (length(trim(first_name)) between 1 and 80),
  last_name text not null check (length(trim(last_name)) between 1 and 80),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  whatsapp text not null check (length(whatsapp) between 6 and 32),
  brand text not null check (length(trim(brand)) between 1 and 120),
  brand_link text check (brand_link is null or length(brand_link) <= 200),
  product text not null check (length(trim(product)) between 1 and 200),
  where_now text not null check (where_now in ('idea', 'factory', 'production', 'selling')),
  orders_per_day text check (orders_per_day is null or orders_per_day in ('1-5', '5-20', '20-50', '50-100', '100-500', '500+')),
  made text not null check (made in ('none', 'alibaba', 'agent', 'own')),
  shipping text not null check (shipping in ('self', 'dropship', '3pl', 'none')),
  markets text[] not null default '{}',
  frustration text not null check (length(trim(frustration)) between 1 and 800),
  budget text not null check (budget in ('<2k', '2-5k', '5-15k', '15-50k', '50k+', 'unsure')),
  email_optin boolean not null default false,
  -- worked out by the server from the answers, never taken from the browser
  stage smallint not null check (stage between 0 and 6),
  hot boolean not null default false,
  -- where the lead came from
  utm_source text, utm_medium text, utm_campaign text, utm_content text, page text,
  -- delivery
  emailed_at timestamptz,
  email_error text,
  next_stage_requested_at timestamptz,
  next_stage_sent_at timestamptz,
  -- the team's own follow-up: new → contacted → call booked → client / not a fit
  status text not null default 'new' check (status in ('new', 'contacted', 'call_booked', 'client', 'not_a_fit')),
  constraint roadmap_orders_when_selling check ((where_now = 'selling') = (orders_per_day is not null))
);
create index if not exists roadmap_leads_created on public.roadmap_leads (created_at desc);
create index if not exists roadmap_leads_email on public.roadmap_leads (lower(email));

alter table public.roadmap_leads enable row level security;

drop policy if exists roadmap_leads_read on public.roadmap_leads;
create policy roadmap_leads_read on public.roadmap_leads for select using (public.staff_has('clients.manage'));
drop policy if exists roadmap_leads_status on public.roadmap_leads;
create policy roadmap_leads_status on public.roadmap_leads for update
  using (public.staff_has('clients.manage')) with check (public.staff_has('clients.manage'));
-- No insert or delete policy: the server writes leads; nobody deletes them from the app.

commit;
