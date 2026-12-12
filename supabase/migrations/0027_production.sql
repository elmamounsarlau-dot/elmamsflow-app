begin;
-- =====================================================================
-- 0027 — Production: a client's sourcing order followed stage by stage
--        (product spec → samples → production → quality check → shipping to our warehouse → in our warehouse),
--        with the updates, photos and documents the team posts. The client follows it in their account.
--  * Clients see their own production orders, updates and files (read only).
--  * Only team members with "Manage production orders" (owner; manager by default) create or change them.
--  * Nothing here shows costs: prices and payments stay in invoices.
-- Additive: nothing existing is changed or removed.
-- =====================================================================

create sequence if not exists public.production_seq;

create table if not exists public.production_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  ref text not null unique default ('PO-' || lpad(nextval('public.production_seq')::text, 4, '0')),
  title text not null check (length(trim(title)) between 1 and 160),
  quantity integer check (quantity is null or quantity > 0),
  stage text not null default 'spec' check (stage in ('spec', 'samples', 'production', 'qc', 'shipping', 'received')),
  -- when the goods are expected ready in our warehouse
  ready_by date,
  cancelled boolean not null default false,
  -- the stock inbound that brings these goods into the warehouse (same client)
  inbound_id uuid references public.inbounds (id) on delete set null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists production_orders_org on public.production_orders (org_id);

create table if not exists public.production_updates (
  id uuid primary key default gen_random_uuid(),
  production_id uuid not null references public.production_orders (id) on delete cascade,
  -- the stage the order was at when this update was posted
  stage text not null check (stage in ('spec', 'samples', 'production', 'qc', 'shipping', 'received')),
  body text not null check (length(trim(body)) between 1 and 4000),
  -- optional link to a video or a shared folder
  link text check (link is null or (link ~ '^https://' and length(link) <= 500)),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index if not exists production_updates_order on public.production_updates (production_id, created_at);

create table if not exists public.production_files (
  id uuid primary key default gen_random_uuid(),
  production_id uuid not null references public.production_orders (id) on delete cascade,
  update_id uuid references public.production_updates (id) on delete cascade,
  path text not null,
  name text not null,
  type text not null,
  size integer not null,
  uploaded_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index if not exists production_files_order on public.production_files (production_id);

-- A linked inbound must belong to the same client.
create or replace function public.production_orders_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.inbound_id is not null and not exists (select 1 from inbounds where id = new.inbound_id and org_id = new.org_id) then
    raise exception 'This inbound belongs to another client.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.org_id <> old.org_id then
    raise exception 'A production order cannot move to another client.';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists production_orders_check on public.production_orders;
create trigger production_orders_check before insert or update on public.production_orders
  for each row execute function public.production_orders_check();

-- ---------- Who sees and changes what ----------
alter table public.production_orders enable row level security;
alter table public.production_updates enable row level security;
alter table public.production_files enable row level security;

drop policy if exists production_orders_read on public.production_orders;
create policy production_orders_read on public.production_orders for select using (public.can_see(org_id));
drop policy if exists production_orders_insert on public.production_orders;
create policy production_orders_insert on public.production_orders for insert with check (public.staff_has('production.manage'));
drop policy if exists production_orders_update on public.production_orders;
create policy production_orders_update on public.production_orders for update
  using (public.staff_has('production.manage')) with check (public.staff_has('production.manage'));
-- No delete policy: an order is cancelled, never deleted.

drop policy if exists production_updates_read on public.production_updates;
create policy production_updates_read on public.production_updates for select using (
  exists (select 1 from public.production_orders p where p.id = production_id and public.can_see(p.org_id)));
drop policy if exists production_updates_write on public.production_updates;
create policy production_updates_write on public.production_updates for all
  using (public.staff_has('production.manage')) with check (public.staff_has('production.manage'));

drop policy if exists production_files_read on public.production_files;
create policy production_files_read on public.production_files for select using (
  exists (select 1 from public.production_orders p where p.id = production_id and public.can_see(p.org_id)));
drop policy if exists production_files_write on public.production_files;
create policy production_files_write on public.production_files for all
  using (public.staff_has('production.manage')) with check (public.staff_has('production.manage'));

-- ---------- The new permission: managers get it too (the owner role already has everything) ----------
update public.roles r set perms = array_append(r.perms, 'production.manage')
from public.organizations o
where o.id = r.org_id and o.kind = 'owner' and r.key = 'manager' and not ('production.manage' = any (r.perms));

-- ---------- Private bucket for photos and documents (Supabase only) ----------
do $b$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('production', 'production', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
    on conflict (id) do nothing;
  end if;
end $b$;

commit;
