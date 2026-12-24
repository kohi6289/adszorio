-- Customer accounts (NPI-1234).
-- Customers sign in with Google or email + password (Supabase Auth). They are NOT admins: admin access still
-- needs a row in admin_users. Customers never read the orders table directly (it holds risk flags, IP country
-- and internal notes); server code reads only their own orders, with a fixed list of safe columns.

-- Which account an order belongs to. Guest orders stay null until a customer with the same VERIFIED email
-- signs in, then they are linked (see claimGuestOrders in src/lib/customer/auth.ts).
alter table public.orders add column user_id uuid references auth.users(id) on delete set null;
create index orders_user_id_idx on public.orders (user_id, created_at desc) where user_id is not null;

-- "New update" badges: customer_updated_at moves whenever the customer can see something change
-- (status, payment, quantity, link, price, delivery progress); customer_seen_at when they open the order.
alter table public.orders add column customer_updated_at timestamptz not null default now();
alter table public.orders add column customer_seen_at timestamptz;
-- Backfill without the updated_at trigger, so existing orders keep their real "last updated" time.
alter table public.orders disable trigger set_updated_at;
update public.orders set customer_updated_at = updated_at, customer_seen_at = updated_at;
alter table public.orders enable trigger set_updated_at;

create table public.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (full_name is null or length(full_name) <= 100),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),   -- E.164
  country text check (country is null or country ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.customer_profiles
  for each row execute function public.set_updated_at();

alter table public.customer_profiles enable row level security;
create policy admin_all on public.customer_profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy own_read on public.customer_profiles for select to authenticated using (user_id = auth.uid());
create policy own_insert on public.customer_profiles for insert to authenticated with check (user_id = auth.uid());
create policy own_update on public.customer_profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
