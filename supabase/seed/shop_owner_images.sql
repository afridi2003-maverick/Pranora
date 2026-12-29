-- Pictures for the products of the demo pet shop: free Unsplash photos of the kind of product,
-- not of the exact pack. A product that already has a picture keeps it.
do $$
declare
  v_count integer;
begin
  update public.products p
  set images = array['https://images.unsplash.com/photo-' || v.photo || '?w=500&auto=format&fit=crop&q=60']
  from (values
    ('SmartHeart Adult Cat Food Chicken & Tuna (1.2kg)', '1764576504536-dbdfa4cb1d9a'),
    ('SmartHeart Adult Cat Food Chicken & Tuna (3kg)', '1767023028317-bbafd3157967'),
    ('SmartHeart Kitten Food (1.1kg)', '1622116687909-cef78d530432'),
    ('SmartHeart Adult Cat Can Tuna in Jelly (400g)', '1724331524660-35c3653f5aca'),
    ('Whiskas Adult Cat Pouch Tuna (80g)', '1623903088094-dba345c6a7b1'),
    ('Zoi Adult Cat Food Mixed Flavor (1kg)', '1558993457-4bc6ec2c3734'),
    ('SmartHeart Adult Dog Food Roast Beef (3kg)', '1714068691210-073dc52c6c1d'),
    ('SmartHeart Adult Dog Food Chicken & Egg (3kg)', '1767023024653-3d6f74909ccf'),
    ('SmartHeart Puppy Food Beef & Milk (2.7kg)', '1723065314557-e2a6b8a41d08'),
    ('SmartHeart Adult Dog Can Beef & Liver (400g)', '1647616040796-dabccb86bd06'),
    ('SmartHeart Rabbit Food Raspberry (1kg)', '1647626546098-d2bcf48551ce'),
    ('Me-O Bentonite Cat Litter Unscented (5L)', '1727510160238-3c17eb5e6120'),
    ('Me-O Bentonite Cat Litter Lemon (10L)', '1727510153658-643787acb16a'),
    ('Clean Bentonite Cat Litter Lavender (5L)', '1727510152600-199102202dcf'),
    ('Drools Optimum Performance Adult Dog Food (20kg)', '1692906456159-f93a6f3df407'),
    ('Jerhigh Chicken Jerky Dog Treat (50g)', '1741942732547-45a0d0c2b99a'),
    ('Bioline Long Hair Cat Shampoo (250ml)', '1617813480262-bf0ecc1deac0'),
    ('Himalaya Erina-Plus Coat Cleanser with Conditioner (200ml)', '1672426637977-1c84fb473464'),
    ('Himalaya Erina-EP Tick & Flea Powder (150g)', '1786283531783-16dcd3fcc376'),
    ('Reflective Adjustable Cat Collar with Bells', '1596822316110-288c7b8f24f8'),
    ('Stainless Steel Pet Feeding Bowl', '1679224106783-c21b1841412a'),
    ('Cat Litter Scooper', '1719567928185-f8af6022b23b'),
    ('Bendable Feather Teaser Toy with Bells', '1786777031533-e67a73ccd700'),
    ('Rainbow Ball Toy', '1760530675678-4221135a2bd3')
  ) as v (name_en, photo)
  where p.provider_id = 'de4a3a9b-e865-4b49-b0bd-097673790764'
    and p.name_en = v.name_en
    and coalesce(cardinality(p.images), 0) = 0;

  get diagnostics v_count = row_count;
  raise notice '% products got a picture', v_count;
end $$;
