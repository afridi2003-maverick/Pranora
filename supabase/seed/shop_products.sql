-- ============================================================
-- Sample products for the pet shop: dog, cat, cow, goat and poultry
--
-- Demonstration data. Prices and stock are invented, and customers can order these products.
-- Needs one verified pet shop. Without it this file stops and changes nothing.
-- Safe to run again: products that are already there stay as they are.
--
-- To take the samples off sale later, run only this:
--   update public.products set is_active = false
--   where id between 'a0000000-0000-0000-0000-000000000001' and 'a0000000-0000-0000-0000-000000000018';
-- ============================================================

do $$
declare
  -- With several verified shops, put the id of the right one here in quotes
  v_shop uuid := null;
  v_shops text;
  v_count integer;
begin
  select count(*), string_agg(coalesce(name_en, name_bn) || ' = ' || id, ', ')
  into v_count, v_shops
  from public.providers
  where type = 'pet_shop' and verification = 'verified' and (v_shop is null or id = v_shop);

  if v_count = 0 then
    raise exception 'No verified pet shop found. Approve a pet shop in the admin panel first.';
  elsif v_count > 1 then
    raise exception 'Several verified pet shops. Put one id in v_shop: %', v_shops;
  end if;

  select id into v_shop
  from public.providers
  where type = 'pet_shop' and verification = 'verified' and (v_shop is null or id = v_shop);

  insert into public.products (
    id, provider_id, name_bn, name_en, description_bn, description_en,
    category, species, price, sale_price, stock, images, requires_prescription, is_active
  ) values
    ('a0000000-0000-0000-0000-000000000001', v_shop, 'রয়্যাল ক্যানিন ম্যাক্সি অ্যাডাল্ট ডগ ফুড (১৫ কেজি)', 'Royal Canin Maxi Adult Dry Dog Food (15kg)',
     'প্রাপ্তবয়স্ক মাঝারি ও বড় জাতের কুকুরের সম্পূর্ণ সুষম পুষ্টিকর ড্রাই ফুড। হাড় ও জয়েন্ট সুরক্ষায় কার্যকরী।',
     'Balanced complete nutrition for adult large breed dogs. Formulated for digestive health and joint support.',
     'food', '{dog}', 9800, 9200, 24,
     array['https://images.unsplash.com/photo-1589924691995-400dc9ecc119?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000002', v_shop, 'হুইস্কাস ওশান ফিশ ক্যাট ফুড (৩ কেজি)', 'Whiskas Ocean Fish Adult Cat Food (3kg)',
     'বিড়ালের পছন্দের সুস্বাদু সামুদ্রিক মাছের স্বাদযুক্ত ড্রাই ফুড। লোম উজ্জ্বল রাখে ও চোখের দৃষ্টি ভালো রাখে।',
     'Delicious ocean fish flavor for healthy skin, shiny coat, and clear eyesight in adult cats.',
     'food', '{cat}', 1850, 1720, 45,
     array['https://images.unsplash.com/photo-1596854331442-3cf47265cefb?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000003', v_shop, 'ফ্রন্টলাইন প্লাস ফ্লিয়া ও টিক ড্রপস (কুকুর)', 'Frontline Plus Flea & Tick Spot-on for Dogs',
     'উকুন, আঠালি ও মাছি থেকে দ্রুত মুক্তির জন্য ভেটেরিনারি চিকিৎসকদের বিশ্বস্ত স্পট-অন ড্রপ।',
     'Fast-acting, long-lasting treatment and prevention of flea and tick infestations.',
     'medicine', '{dog}', 1450, null, 30,
     array['https://images.unsplash.com/photo-1793539267097-b89df3a3298a?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000004', v_shop, 'বেন্টোনাইট সুবাসিত ক্যাট লিটার (১০ লিটার)', 'Lavender Scented Clumping Cat Litter (10L)',
     'তাত্ক্ষণিক দলা পাকানো প্রিমিয়াম বেন্টোনাইট ক্যাট লিটার। দুর্গন্ধ দূর করে ও পরিষ্কার করা সহজ।',
     'Instant clumping natural bentonite clay cat litter with light lavender scent and 99% dust free.',
     'hygiene', '{cat}', 850, 780, 50,
     array['https://images.unsplash.com/photo-1727510160238-3c17eb5e6120?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000005', v_shop, 'অ্যাডজাস্টেবল রিফ্লেক্টিভ ডগ হারনেস ও লিশ সেট', 'Adjustable Reflective Dog Harness with Leash',
     'রাতে হাঁটার জন্য নিরাপদ রিফ্লেক্টিভ স্ট্র্যাপ এবং সহজে নিয়ন্ত্রণযোগ্য আরামদায়ক ডগ হারনেস।',
     'Breathable mesh chest harness with 3M reflective threads and sturdy leash attachment.',
     'accessories', '{dog}', 1200, 990, 18,
     array['https://images.unsplash.com/photo-1580129518863-f00fcf1d6e68?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000006', v_shop, 'বিড়ালের পালকের টিজার খেলনা', 'Cat Feather Teaser Wand',
     'বিড়ালের চটপটে ভাব এবং মানসিক উদ্দীপনা বৃদ্ধির জন্য মজাদার পালকের টিজার।',
     'A wand with feathers on a string that keeps cats active.',
     'toys', '{cat}', 450, 380, 35,
     array['https://images.unsplash.com/photo-1638826595775-e2eae86cda8e?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000007', v_shop, 'অ্যালোভেরা ও নিম অর্গানিক পেট শ্যাম্পু (৫০০ মিলি)', 'Organic Aloe & Neem Pet Shampoo (500ml)',
     'কুকুর ও বিড়ালের ত্বকের চুলকানি দূর করতে ভেষজ নিম ও ময়েশ্চারাইজিং অ্যালোভেরা শ্যাম্পু।',
     'Soothes itchy skin, deep cleans fur naturally, and prevents fungal or bacterial irritation.',
     'hygiene', '{dog,cat}', 650, 590, 40,
     array['https://images.unsplash.com/photo-1647002380358-fc70ed2f04e0?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000008', v_shop, 'ক্যাটাভিট মাল্টিভিটামিন জেল সাপ্লিমেন্ট (১০০ গ্রাম)', 'Catavit Multi-Vitamin Nutritional Gel (100g)',
     'অসুস্থতা বা অপারেশনের পর দ্রুত রোগ প্রতিরোধ ক্ষমতা বৃদ্ধিতে প্রয়োজনীয় ভিটামিন ও মিনারেল জেল।',
     'High calorie nutritional supplement paste for appetite stimulation and vitality.',
     'medicine', '{cat}', 950, null, 22,
     array['https://images.unsplash.com/photo-1712168044214-f5a272c23a5b?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000009', v_shop, 'গাভীর সুষম দানাদার খাদ্য (২৫ কেজি)', 'Balanced Dairy Cow Feed (25kg)',
     'দুধের গাভীর জন্য ভুট্টা, গমের ভুসি ও খৈল দিয়ে তৈরি দানাদার খাদ্য।',
     'Pellet feed for milking cows, made with maize, wheat bran and oil cake.',
     'food', '{cow}', 1450, 1380, 40,
     array['https://images.unsplash.com/photo-1652720539723-545c3402d322?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000010', v_shop, 'গরু-ছাগলের খনিজ লবণ (২ কেজি)', 'Mineral Salt for Cattle and Goats (2kg)',
     'দানাদার প্রাকৃতিক খনিজ লবণ। খাবারের সঙ্গে মিশিয়ে বা চাটার জন্য পাত্রে দেওয়া যায়।',
     'Natural mineral salt in chunks. Mix it with feed or leave it in a bowl to lick.',
     'food', '{cow,goat}', 320, null, 60,
     array['https://images.unsplash.com/photo-1629285464605-8e6493153fdb?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000011', v_shop, 'গরুর কৃমিনাশক বোলাস (১০টি)', 'Cattle Deworming Bolus (10 pcs)',
     'গরুর কৃমির ওষুধ। মাত্রা পশু চিকিৎসক ঠিক করে দেবেন।',
     'Deworming tablets for cattle. A vet decides the dose.',
     'medicine', '{cow}', 450, null, 35,
     array['https://images.unsplash.com/photo-1550572017-26b5655c1e8c?w=500&auto=format&fit=crop&q=60'], true, true),
    ('a0000000-0000-0000-0000-000000000012', v_shop, 'স্টেইনলেস স্টিলের দুধের বালতি (১০ লিটার)', 'Stainless Steel Milking Bucket (10L)',
     'দুধ দোহনের মজবুত বালতি। সহজে পরিষ্কার করা যায়।',
     'A strong bucket for milking that is easy to clean.',
     'accessories', '{cow,goat}', 1250, 1150, 18,
     array['https://images.unsplash.com/photo-1719567357864-de5ec41892fe?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000013', v_shop, 'ছাগলের দানাদার খাদ্য (১০ কেজি)', 'Goat Pellet Feed (10kg)',
     'বাড়ন্ত ছাগল ও খাসির প্রতিদিনের সুষম খাবার।',
     'Balanced daily feed for growing goats.',
     'food', '{goat}', 680, null, 30,
     array['https://images.unsplash.com/photo-1658086232798-371a6b8eb0c6?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000014', v_shop, 'ছাগলের ভিটামিন ও মিনারেল সিরাপ (৫০০ মিলি)', 'Goat Vitamin and Mineral Syrup (500ml)',
     'ছাগলের খাবারের সঙ্গে দেওয়ার ভিটামিন ও মিনারেল।',
     'Vitamins and minerals to give with a goat''s feed.',
     'medicine', '{goat}', 390, 350, 25,
     array['https://images.unsplash.com/photo-1596470663178-dc2df28026f7?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000015', v_shop, 'লেয়ার মুরগির খাদ্য (২৫ কেজি)', 'Layer Chicken Feed (25kg)',
     'ডিম পাড়া মুরগির জন্য ক্যালসিয়ামসহ সুষম খাবার।',
     'Balanced feed with calcium for laying hens.',
     'food', '{poultry}', 1650, 1590, 50,
     array['https://images.unsplash.com/photo-1567326619821-2664df9c48da?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000016', v_shop, 'মুরগির খাবারের পাত্র (৫ কেজি)', 'Hanging Chicken Feeder (5kg)',
     'ঝুলিয়ে রাখার খাবারের পাত্র। খাবার কম নষ্ট হয়।',
     'A hanging feeder that wastes less feed.',
     'accessories', '{poultry}', 420, null, 28,
     array['https://images.unsplash.com/photo-1569466593977-94ee7ed02ec9?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000017', v_shop, 'হাঁসের খাদ্য (১০ কেজি)', 'Duck Feed (10kg)',
     'ডিম ও মাংসের হাঁসের প্রতিদিনের খাবার।',
     'Daily feed for ducks kept for eggs or meat.',
     'food', '{poultry}', 720, null, 32,
     array['https://images.unsplash.com/photo-1781435177978-5d5bd5029fc5?w=500&auto=format&fit=crop&q=60'], false, true),
    ('a0000000-0000-0000-0000-000000000018', v_shop, 'খামারের জীবাণুনাশক (১ লিটার)', 'Farm Shed Disinfectant (1L)',
     'গোয়াল, খোঁয়াড় ও খাঁচা পরিষ্কারের জীবাণুনাশক। পানিতে মিশিয়ে ব্যবহার করুন।',
     'For cleaning sheds, pens and coops. Mix with water before use.',
     'hygiene', '{cow,goat,poultry}', 550, 499, 45,
     array['https://images.unsplash.com/photo-1550963295-019d8a8a61c5?w=500&auto=format&fit=crop&q=60'], false, true)
  on conflict (id) do nothing;

  get diagnostics v_count = row_count;
  raise notice '% products added to %', v_count, v_shops;
end $$;

-- What visitors now see
select name_en, category, species, coalesce(sale_price, price) as price, stock
from public.products
where id between 'a0000000-0000-0000-0000-000000000001' and 'a0000000-0000-0000-0000-000000000018' and is_active
order by id;
