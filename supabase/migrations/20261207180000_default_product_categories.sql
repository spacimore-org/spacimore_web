insert into public.categories (name, slug, is_active)
values
  ('Fashion', 'fashion', true),
  ('Men''s Shoes', 'mens-shoes', true),
  ('Women''s Shoes', 'womens-shoes', true),
  ('Unisex Shoes', 'unisex-shoes', true),
  ('Sports & Outdoors', 'sports-outdoors', true),
  ('Clothing & Apparel', 'clothing-apparel', true),
  ('Bags & Accessories', 'bags-accessories', true),
  ('Electronics', 'electronics', true),
  ('Phones & Accessories', 'phones-accessories', true),
  ('Computers & Accessories', 'computers-accessories', true),
  ('Home & Living', 'home-living', true),
  ('Beauty & Personal Care', 'beauty-personal-care', true),
  ('Groceries & Beverages', 'groceries-beverages', true),
  ('Baby & Kids', 'baby-kids', true),
  ('Health & Wellness', 'health-wellness', true),
  ('Books & Stationery', 'books-stationery', true),
  ('Automotive', 'automotive', true),
  ('Other', 'other', true)
on conflict (slug) do nothing;
