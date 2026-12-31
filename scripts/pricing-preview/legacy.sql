insert into "contries" (name_en, name_ru, name_de) values ('Egypt', 'Египет', 'Ägypten');
insert into destinations (slug, name_en, name_ru, name_de, country_id, image_url, is_popular, is_featured)
values ('pricing-lab', 'Pricing Lab', 'Лаборатория цен', 'Preislabor', 1, '/hero1.jpg', true, true),
       ('pricing-lab-pickup', 'Lab Marina', 'Марина', 'Yachthafen', 1, '/hero1.jpg', false, false);
insert into trips (
  slug, title_en, title_ru, title_de, description_en, description_ru, description_de,
  long_description_en, long_description_ru, long_description_de,
  assets_urls, travel_time, destination_id, adult_trip_price_in_cents,
  english_adult_trip_price_in_cents, original_adult_trip_price_in_cents, child_trip_price_in_cents,
  child_age, infant_age, is_available, is_featured, duration, available_days, service_format, badge
) values (
  'pricing-v2-switch', 'Pricing switch test', 'Проверка режима цен', 'Preiswechsel testen',
  'Use this tour to test draft, activation and restoration in the isolated Dashboard.',
  'Этот тур позволяет проверить черновик, активацию и возврат прежних цен.',
  'Testen Sie Entwurf, Aktivierung und Rückkehr zu den ursprünglichen Preisen.',
  '<p>Isolated preview fixture for testing pricing changes.</p>',
  '<p>Тестовый тур для проверки смены цен.</p>',
  '<p>Testtour für Preisänderungen in der Vorschau.</p>',
  array['/hero1.jpg?type=image'], '09:00', 1, 6250, 5900, 7500, 3800, '4–11', '0–3',
  true, true, '6 hours', array['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'], 'group', 'Wow Price'
);
