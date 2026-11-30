-- Catalog foundation: categories, products and product images.
-- Prices are stored in kobo (minor units), matching Paystack amounts.

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 2 and 160),
  description text check (description is null or char_length(description) <= 5000),
  price_kobo bigint not null check (price_kobo > 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  status text not null default 'draft'
    check (status in ('draft', 'pending', 'live', 'rejected', 'archived')),
  review_note text,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_vendor_idx on public.products (vendor_id);
create index if not exists products_status_idx on public.products (status, created_at desc);
create index if not exists products_category_idx on public.products (category_id);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now()
);

create index if not exists product_images_product_idx on public.product_images (product_id, position);

create or replace function public.touch_products_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_products_updated_at on public.products;
create trigger touch_products_updated_at
  before update on public.products
  for each row execute function public.touch_products_updated_at();

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;

revoke all on table public.categories, public.products, public.product_images from anon, authenticated;
grant select on table public.categories to anon, authenticated;
grant select on table public.products to anon, authenticated;
grant select on table public.product_images to anon, authenticated;
grant insert, update, delete on table public.products to authenticated;
grant insert, update, delete on table public.product_images to authenticated;

drop policy if exists "Anyone can read active categories" on public.categories;
create policy "Anyone can read active categories"
  on public.categories for select to anon, authenticated
  using (is_active);

-- Only approved vendors can have live products, and the shop only shows live ones.
drop policy if exists "Anyone can read live products" on public.products;
create policy "Anyone can read live products"
  on public.products for select to anon, authenticated
  using (
    status = 'live'
    and exists (
      select 1 from public.vendor_profiles v
      where v.user_id = products.vendor_id and v.verification_status = 'approved'
    )
  );

drop policy if exists "Vendors can read their own products" on public.products;
create policy "Vendors can read their own products"
  on public.products for select to authenticated
  using ((select auth.uid()) = vendor_id);

-- Vendors may only create drafts or submit for review; going live is an admin decision.
drop policy if exists "Approved vendors can create products" on public.products;
create policy "Approved vendors can create products"
  on public.products for insert to authenticated
  with check (
    (select auth.uid()) = vendor_id
    and status in ('draft', 'pending')
    and reviewed_by is null and reviewed_at is null and review_note is null
    and exists (
      select 1 from public.vendor_profiles v
      where v.user_id = (select auth.uid()) and v.verification_status = 'approved'
    )
  );

drop policy if exists "Vendors can edit unpublished products" on public.products;
create policy "Vendors can edit unpublished products"
  on public.products for update to authenticated
  using ((select auth.uid()) = vendor_id and status in ('draft', 'pending', 'rejected'))
  with check (
    (select auth.uid()) = vendor_id
    and status in ('draft', 'pending')
    and reviewed_by is null and reviewed_at is null and review_note is null
  );

drop policy if exists "Vendors can delete unpublished products" on public.products;
create policy "Vendors can delete unpublished products"
  on public.products for delete to authenticated
  using ((select auth.uid()) = vendor_id and status in ('draft', 'rejected'));

drop policy if exists "Anyone can read images of visible products" on public.product_images;
create policy "Anyone can read images of visible products"
  on public.product_images for select to anon, authenticated
  using (
    exists (
      select 1 from public.products p
      where p.id = product_images.product_id
        and (p.status = 'live' or p.vendor_id = (select auth.uid()))
    )
  );

drop policy if exists "Vendors can manage images of unpublished products" on public.product_images;
create policy "Vendors can manage images of unpublished products"
  on public.product_images for all to authenticated
  using (
    exists (
      select 1 from public.products p
      where p.id = product_images.product_id
        and p.vendor_id = (select auth.uid())
        and p.status in ('draft', 'pending', 'rejected')
    )
  )
  with check (
    exists (
      select 1 from public.products p
      where p.id = product_images.product_id
        and p.vendor_id = (select auth.uid())
        and p.status in ('draft', 'pending', 'rejected')
    )
  );
