create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.quote_inquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  customer_name text not null check (length(trim(customer_name)) between 1 and 120),
  email text not null check (length(trim(email)) between 3 and 254),
  project_description text not null check (length(trim(project_description)) between 1 and 5000),
  status text not null default 'new' check (status in ('new', 'in_progress', 'completed'))
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(trim(name)) between 1 and 120),
  description text not null check (length(trim(description)) between 1 and 1000),
  price_cents integer not null check (price_cents > 0),
  active boolean not null default false
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  customer_name text not null check (length(trim(customer_name)) between 1 and 120),
  customer_email text not null check (length(trim(customer_email)) between 3 and 254),
  total_cents integer not null check (total_cents > 0),
  status text not null default 'awaiting_e_transfer'
    check (status in ('awaiting_e_transfer', 'paid', 'in_production', 'shipped', 'cancelled'))
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  item_name text not null,
  quantity integer not null check (quantity between 1 and 100),
  unit_price_cents integer not null check (unit_price_cents > 0)
);

alter table public.admin_users enable row level security;
alter table public.quote_inquiries enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "Admins can view their own access record"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Anyone can submit a new quote inquiry"
  on public.quote_inquiries for insert to anon, authenticated
  with check (status = 'new');

create policy "Admins can view quote inquiries"
  on public.quote_inquiries for select to authenticated
  using (
    exists (
      select 1 from public.admin_users
      where admin_users.user_id = (select auth.uid())
    )
  );

create policy "Admins can update quote inquiry status"
  on public.quote_inquiries for update to authenticated
  using (
    exists (
      select 1 from public.admin_users
      where admin_users.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.admin_users
      where admin_users.user_id = (select auth.uid())
    )
  );

create policy "Anyone can view active products"
  on public.products for select to anon, authenticated
  using (active = true);

create policy "Admins can manage products"
  on public.products for all to authenticated
  using (
    exists (
      select 1 from public.admin_users
      where admin_users.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.admin_users
      where admin_users.user_id = (select auth.uid())
    )
  );

create policy "Admins can view orders"
  on public.orders for select to authenticated
  using (
    exists (
      select 1 from public.admin_users
      where admin_users.user_id = (select auth.uid())
    )
  );

create policy "Admins can update order status"
  on public.orders for update to authenticated
  using (
    exists (
      select 1 from public.admin_users
      where admin_users.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.admin_users
      where admin_users.user_id = (select auth.uid())
    )
  );

create policy "Admins can view order items"
  on public.order_items for select to authenticated
  using (
    exists (
      select 1 from public.admin_users
      where admin_users.user_id = (select auth.uid())
    )
  );

grant select on public.admin_users to authenticated;
grant insert on public.quote_inquiries to anon, authenticated;
grant select, update on public.quote_inquiries to authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;
