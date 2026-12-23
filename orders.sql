-- Thrift Uncle: UPI orders. Run once in Supabase → SQL Editor.
-- ▼ Change the email on the "insert into public.store_owners" line to your owner login.

create table if not exists public.store_owners (user_id uuid primary key references auth.users on delete cascade);
alter table public.store_owners enable row level security;   -- no policies: not readable from the browser
insert into public.store_owners select id from auth.users where email = 'thebytekid01@gmai.com' on conflict do nothing;

create or replace function public.is_store_owner() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from store_owners where user_id = auth.uid()) $$;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique check (order_code ~ '^TU-[A-Z0-9]{4}$'),
  status text not null default 'pending' check (status in ('pending','paid','cancelled')),
  customer_name text not null check (char_length(customer_name) between 2 and 60),
  customer_city text not null check (char_length(customer_city) between 3 and 60),
  customer_ig text check (char_length(customer_ig) <= 40),
  items jsonb not null,
  base_amount numeric(10,2) not null,
  exact_amount numeric(10,2) not null,
  utr text not null check (utr ~ '^[0-9]{12}$'),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create unique index if not exists orders_utr_once on public.orders (utr) where status <> 'cancelled';

create table if not exists public.upi_payments (
  id bigint generated always as identity primary key,
  amount numeric(10,2) not null,
  utr text unique,
  order_id uuid references public.orders on delete set null,
  used boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;
alter table public.upi_payments enable row level security;
drop policy if exists orders_public_insert on public.orders;
create policy orders_public_insert on public.orders for insert to anon, authenticated with check (status = 'pending');
drop policy if exists orders_owner_read on public.orders;
create policy orders_owner_read on public.orders for select to authenticated using (public.is_store_owner());
drop policy if exists orders_owner_update on public.orders;
create policy orders_owner_update on public.orders for update to authenticated using (public.is_store_owner()) with check (public.is_store_owner());
drop policy if exists orders_owner_delete on public.orders;
create policy orders_owner_delete on public.orders for delete to authenticated using (public.is_store_owner());
drop policy if exists payments_owner_read on public.upi_payments;
create policy payments_owner_read on public.upi_payments for select to authenticated using (public.is_store_owner());

-- Never trust browser prices: rebuild items and totals from the products table.
create or replace function public.check_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare ids text[]; n int; total numeric; clean jsonb;
begin
  select array_agg(distinct e->>'id') into ids from jsonb_array_elements(new.items) e;
  if coalesce(cardinality(ids), 0) not between 1 and 20 then raise exception 'invalid items'; end if;
  select count(*), sum(price), jsonb_agg(jsonb_build_object('id', id, 'title', title, 'size', size, 'price', price))
    into n, total, clean from products where id::text = any(ids) and not coalesce(is_sold_out, false);
  if n <> cardinality(ids) then raise exception 'an item is sold out or missing'; end if;
  if new.base_amount <> total or new.exact_amount <= total or new.exact_amount > total + 0.99 then
    raise exception 'amount does not match current prices';
  end if;
  new.items := clean; new.status := 'pending'; new.created_at := now(); new.paid_at := null;
  return new;
end $$;
drop trigger if exists orders_check on public.orders;
create trigger orders_check before insert on public.orders for each row execute function public.check_order();

-- Atomic: mark paid + lock every item, or do nothing.
create or replace function public.fulfil_order(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare o orders; ids text[];
begin
  select * into o from orders where id = p_id and status = 'pending' for update;
  if not found then return false; end if;
  select array_agg(e->>'id') into ids from jsonb_array_elements(o.items) e;
  perform 1 from products where id::text = any(ids) order by id for update;
  if (select count(*) from products where id::text = any(ids) and not coalesce(is_sold_out, false)) <> cardinality(ids) then
    return false;   -- already sold to someone else: stays pending for the owner to refund
  end if;
  update products set is_sold_out = true where id::text = any(ids);
  update orders set status = 'paid', paid_at = now() where id = p_id;
  return true;
end $$;

-- Auto-match only when there is exactly one safe candidate.
create or replace function public.match_payment(p_pay bigint) returns text
language plpgsql security definer set search_path = public as $$
declare p upi_payments; found_ids uuid[];
begin
  select * into p from upi_payments where id = p_pay and not used and created_at > now() - interval '15 minutes' for update;
  if not found then return 'no_payment'; end if;
  select array_agg(id) into found_ids from orders
    where status = 'pending' and exact_amount = p.amount and created_at > now() - interval '30 minutes'
      and (p.utr is null or utr = p.utr);
  if found_ids is null then return 'waiting_for_order'; end if;
  if cardinality(found_ids) > 1 then return 'manual_review'; end if;
  if not fulfil_order(found_ids[1]) then return 'manual_review'; end if;
  update upi_payments set used = true, order_id = found_ids[1] where id = p.id;
  return 'paid';
end $$;

create or replace function public.record_payment(p_amount numeric, p_utr text) returns text
language plpgsql security definer set search_path = public as $$
declare pid bigint;
begin
  perform pg_advisory_xact_lock(hashtext('upi:' || p_amount::text));
  if p_utr is null and exists (select 1 from upi_payments where amount = p_amount and created_at > now() - interval '2 minutes')
    then return 'duplicate'; end if;
  insert into upi_payments (amount, utr) values (p_amount, p_utr) on conflict (utr) do nothing returning id into pid;
  if pid is null then return 'duplicate'; end if;
  return match_payment(pid);
end $$;

-- The bank alert often arrives before the customer types the UTR.
create or replace function public.match_new_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid bigint;
begin
  perform pg_advisory_xact_lock(hashtext('upi:' || new.exact_amount::text));
  for pid in select id from upi_payments where amount = new.exact_amount and not used order by id desc loop
    exit when match_payment(pid) = 'paid';
  end loop;
  return null;
end $$;
drop trigger if exists orders_match on public.orders;
create trigger orders_match after insert on public.orders for each row execute function public.match_new_order();

create or replace function public.broadcast_order() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(jsonb_build_object('status', new.status), 'status', 'order:' || new.id::text, false);
  return null;
end $$;
drop trigger if exists orders_broadcast on public.orders;
create trigger orders_broadcast after update of status on public.orders for each row execute function public.broadcast_order();

create or replace function public.order_status(p_id uuid) returns text
language sql stable security definer set search_path = public as
$$ select status from orders where id = p_id $$;

create or replace function public.admin_mark_paid(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not is_store_owner() then raise exception 'permission denied'; end if;
  return fulfil_order(p_id);
end $$;

revoke execute on function public.fulfil_order(uuid), public.match_payment(bigint), public.record_payment(numeric, text),
  public.admin_mark_paid(uuid) from public, anon, authenticated;
grant execute on function public.record_payment(numeric, text) to service_role;
grant execute on function public.admin_mark_paid(uuid) to authenticated;
grant execute on function public.order_status(uuid), public.is_store_owner() to anon, authenticated;

do $$ begin alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; end $$;
