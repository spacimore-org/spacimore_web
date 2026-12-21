begin;

alter table public.categories
  add column parent_id uuid references public.categories (id) on delete set null,
  add column attribute_schema jsonb not null default '[]'::jsonb
    check (jsonb_typeof(attribute_schema) = 'array');

create index categories_parent_idx on public.categories (parent_id);

alter table public.products
  add column subcategory_id uuid references public.categories (id) on delete set null,
  add column brand text check (brand is null or char_length(btrim(brand)) between 1 and 100),
  add column product_condition text not null default 'new'
    check (product_condition in ('new', 'used', 'refurbished')),
  add column compare_at_price_kobo bigint check (compare_at_price_kobo is null or compare_at_price_kobo > 0),
  add column sku text check (sku is null or char_length(btrim(sku)) between 1 and 80),
  add column barcode text check (barcode is null or char_length(btrim(barcode)) between 1 and 120),
  add column low_stock_threshold integer not null default 5
    check (low_stock_threshold between 0 and 999999),
  add column wizard_data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(wizard_data) = 'object');

alter table public.products
  drop constraint if exists products_price_kobo_check,
  add constraint products_price_kobo_status_check
    check ((status = 'draft' and price_kobo >= 0) or (status <> 'draft' and price_kobo > 0));

create unique index products_vendor_sku_idx
  on public.products (vendor_id, lower(sku))
  where sku is not null;

create or replace function public.validate_product_category_hierarchy()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.category_id is not null and not exists (
    select 1
    from public.categories as parent
    where parent.id = new.category_id
      and parent.parent_id is null
      and parent.is_active
  ) then
    raise exception 'category must be an active top-level category'
      using errcode = '22023';
  end if;
  if new.subcategory_id is not null and not exists (
    select 1
    from public.categories as child
    where child.id = new.subcategory_id
      and child.parent_id = new.category_id
      and child.is_active
  ) then
    raise exception 'subcategory must belong to the selected active category'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger validate_product_category_hierarchy
  before insert or update of category_id, subcategory_id on public.products
  for each row execute function public.validate_product_category_hierarchy();

revoke all on function public.validate_product_category_hierarchy() from public, anon, authenticated;

create table public.vendor_product_financials (
  product_id uuid primary key references public.products (id) on delete cascade,
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete cascade,
  cost_price_kobo bigint check (cost_price_kobo is null or cost_price_kobo >= 0),
  updated_at timestamptz not null default now()
);

alter table public.vendor_product_financials enable row level security;
revoke all on table public.vendor_product_financials from public, anon, authenticated;
grant select, insert, update, delete on table public.vendor_product_financials to authenticated;

create policy "Vendors manage their own private product costs"
  on public.vendor_product_financials for all to authenticated
  using (
    vendor_id = (select auth.uid())
    and exists (
      select 1 from public.products as p
      where p.id = vendor_product_financials.product_id
        and p.vendor_id = (select auth.uid())
    )
  )
  with check (
    vendor_id = (select auth.uid())
    and exists (
      select 1 from public.products as p
      where p.id = vendor_product_financials.product_id
        and p.vendor_id = (select auth.uid())
    )
  );

with category_children(parent_slug, name, slug) as (
  values
    ('clothing-apparel', 'Jeans', 'jeans'),
    ('clothing-apparel', 'Trousers', 'trousers'),
    ('clothing-apparel', 'Shirts & Tops', 'shirts-tops'),
    ('clothing-apparel', 'Dresses', 'dresses'),
    ('clothing-apparel', 'Skirts', 'skirts'),
    ('clothing-apparel', 'Outerwear', 'outerwear'),
    ('mens-shoes', 'Sneakers', 'mens-sneakers'),
    ('mens-shoes', 'Formal Shoes', 'mens-formal-shoes'),
    ('mens-shoes', 'Sandals', 'mens-sandals'),
    ('mens-shoes', 'Boots', 'mens-boots'),
    ('womens-shoes', 'Heels', 'womens-heels'),
    ('womens-shoes', 'Flats', 'womens-flats'),
    ('womens-shoes', 'Sneakers', 'womens-sneakers'),
    ('womens-shoes', 'Sandals', 'womens-sandals'),
    ('unisex-shoes', 'Sneakers', 'unisex-sneakers'),
    ('unisex-shoes', 'Sandals', 'unisex-sandals'),
    ('electronics', 'Phones', 'electronics-phones'),
    ('electronics', 'Computers', 'electronics-computers'),
    ('electronics', 'Audio', 'electronics-audio'),
    ('home-living', 'Furniture', 'home-furniture'),
    ('home-living', 'Kitchen', 'home-kitchen'),
    ('home-living', 'Home Decor', 'home-decor'),
    ('groceries-beverages', 'Food', 'groceries-food'),
    ('groceries-beverages', 'Beverages', 'groceries-beverages-drinks'),
    ('other', 'Handmade & Artisan', 'handmade-artisan')
)
insert into public.categories (name, slug, parent_id, is_active)
select child.name, child.slug, parent.id, true
from category_children as child
join public.categories as parent on parent.slug = child.parent_slug
on conflict (slug) do nothing;

update public.categories
set attribute_schema = '[
  {"name":"Gender","type":"select","required":false,"options":["Men","Women","Unisex","Kids"]},
  {"name":"Material","type":"text","required":false},
  {"name":"Fit","type":"select","required":false,"options":["Slim","Regular","Relaxed","Oversized"]}
]'::jsonb
where slug in ('fashion', 'clothing-apparel');

update public.categories
set attribute_schema = '[
  {"name":"Brand","type":"text","required":false},
  {"name":"Model","type":"text","required":false},
  {"name":"RAM","type":"select","required":false,"options":["2 GB","4 GB","6 GB","8 GB","12 GB","16 GB","Other"]},
  {"name":"Storage","type":"select","required":false,"options":["32 GB","64 GB","128 GB","256 GB","512 GB","1 TB","Other"]},
  {"name":"Screen size","type":"number","required":false},
  {"name":"Operating system","type":"text","required":false},
  {"name":"Warranty","type":"text","required":false}
]'::jsonb
where slug in ('electronics', 'phones-accessories', 'computers-accessories');

update public.categories
set attribute_schema = '[
  {"name":"Net weight","type":"number","required":false},
  {"name":"Unit of measurement","type":"select","required":false,"options":["g","kg","ml","L","pieces"]},
  {"name":"Expiry information","type":"text","required":false},
  {"name":"Storage requirements","type":"select","required":false,"options":["Room temperature","Refrigerated","Frozen"]},
  {"name":"Perishable","type":"boolean","required":false}
]'::jsonb
where slug = 'groceries-beverages';

update public.categories
set attribute_schema = '[
  {"name":"Material","type":"text","required":false},
  {"name":"Assembly required","type":"boolean","required":false}
]'::jsonb
where slug = 'home-living';

create or replace function public.update_category_configuration(
  p_category_id uuid,
  p_parent_id uuid,
  p_attribute_schema jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category_id uuid;
begin
  if not public.admin_has_role('super_admin', 'moderator') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_attribute_schema is null or jsonb_typeof(p_attribute_schema) is distinct from 'array' then
    raise exception 'attribute schema must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_attribute_schema) > 40 or p_category_id = p_parent_id then
    raise exception 'invalid category configuration' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_attribute_schema) as definition(value)
    where jsonb_typeof(definition.value) is distinct from 'object'
      or jsonb_typeof(definition.value->'name') is distinct from 'string'
      or btrim(definition.value->>'name') = ''
      or jsonb_typeof(definition.value->'required') is distinct from 'boolean'
      or coalesce(definition.value->>'type', '') not in ('text', 'number', 'boolean', 'select', 'multiselect')
      or (
        definition.value->>'type' in ('select', 'multiselect')
        and (
          jsonb_typeof(definition.value->'options') is distinct from 'array'
          or exists (
            select 1
            from jsonb_array_elements(
              case
                when jsonb_typeof(definition.value->'options') = 'array' then definition.value->'options'
                else '[]'::jsonb
              end
            ) as attribute_option(value)
            where jsonb_typeof(attribute_option.value) is distinct from 'string'
              or btrim(attribute_option.value #>> '{}') = ''
          )
        )
      )
  ) or (
    select count(*) <> count(distinct lower(definition.value->>'name'))
    from jsonb_array_elements(p_attribute_schema) as definition(value)
  ) then
    raise exception 'invalid category attribute definition' using errcode = '22023';
  end if;
  if not exists (select 1 from public.categories where id = p_category_id) then
    raise exception 'category not found' using errcode = 'P0002';
  end if;
  if p_parent_id is not null and not exists (
    select 1 from public.categories as parent
    where parent.id = p_parent_id
      and parent.is_active
      and parent.parent_id is null
  ) then
    raise exception 'parent category not found or inactive' using errcode = 'P0002';
  end if;

  update public.categories
  set parent_id = p_parent_id,
      attribute_schema = p_attribute_schema
  where id = p_category_id
  returning id into v_category_id;

  perform public.record_admin_action(
    'category.configure',
    'category',
    v_category_id::text,
    jsonb_build_object(
      'parent_id', p_parent_id,
      'attribute_schema', p_attribute_schema
    )
  );
  return v_category_id;
end;
$$;

revoke all on function public.update_category_configuration(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.update_category_configuration(uuid, uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
