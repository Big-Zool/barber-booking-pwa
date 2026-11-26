-- Seed data. Prices are placeholders the owner replaces in the dashboard.

insert into public.settings (id, home_enabled, travel_fee, home_buffer_min, slot_step_min, days_ahead, loyalty_target,
                             barber_name, bio, studio_address, city, instagram, phone)
values (true, true, 200, 30, 15, 30, 5,
        'Adam M.',
        'Precise cuts, clean fades and a calm half hour in the chair. Book a slot at the studio, or I bring the full kit to you.',
        'Studio address, Famagusta', 'Famagusta', 'ambarber', '+90 533 000 00 00')
on conflict (id) do nothing;

-- Monday to Saturday 08:00–21:00, Sunday closed (0 = Sunday)
insert into public.hours (weekday, is_open, open_time, close_time) values
  (0, false, '08:00', '21:00'),
  (1, true,  '08:00', '21:00'),
  (2, true,  '08:00', '21:00'),
  (3, true,  '08:00', '21:00'),
  (4, true,  '08:00', '21:00'),
  (5, true,  '08:00', '21:00'),
  (6, true,  '08:00', '21:00')
on conflict (weekday) do nothing;

insert into public.services (name_en, name_ar, name_tr, name_ru, desc_en, desc_ar, desc_tr, desc_ru, price, duration_min, home_ok, active, sort) values
  ('Men''s cut', 'قصّة رجالية', 'Erkek saç kesimi', 'Мужская стрижка',
   'Consultation, cut and style, finished with a hot towel.',
   'استشارة وقصّ وتصفيف، مع منشفة ساخنة في النهاية.',
   'Danışma, kesim ve şekillendirme; sıcak havluyla biter.',
   'Консультация, стрижка и укладка, в конце — горячее полотенце.',
   500, 30, true, true, 1),
  ('Fade', 'تدريج (فيد)', 'Fade', 'Фейд',
   'Skin or low fade, blended by hand and sharpened at the edges.',
   'تدريج من الجلد أو منخفض، ممزوج يدويًا بحواف حادة.',
   'Sıfır ya da alçak fade, elle geçişli ve keskin hatlı.',
   'Фейд от кожи или низкий, ручной переход и чёткий контур.',
   600, 45, true, true, 2),
  ('Beard', 'تهذيب اللحية', 'Sakal', 'Борода',
   'Shape, line-up and hot towel.',
   'تشكيل وتحديد ومنشفة ساخنة.',
   'Şekil, kontür ve sıcak havlu.',
   'Форма, контур и горячее полотенце.',
   300, 20, true, true, 3),
  ('Cut + beard', 'قصّة + لحية', 'Saç + sakal', 'Стрижка + борода',
   'The full refresh in one sitting.',
   'تجديد كامل في جلسة واحدة.',
   'Tek seansta komple yenilenme.',
   'Полное обновление за один визит.',
   750, 50, true, true, 4),
  ('Child under 12', 'قصّة أطفال (دون 12)', 'Çocuk (12 yaş altı)', 'Детская (до 12 лет)',
   'A patient, quick cut for young clients.',
   'قصّة سريعة وبصبر للعملاء الصغار.',
   'Küçük müşteriler için sabırlı ve hızlı bir kesim.',
   'Быстрая и спокойная стрижка для юных клиентов.',
   400, 30, true, true, 5),
  ('Colour or bleach', 'صبغة أو تفتيح', 'Boya veya açma', 'Окрашивание или осветление',
   'Colour, toning or bleach, done at the studio.',
   'صبغ أو تنغيم أو تفتيح، في الاستوديو.',
   'Boya, tonlama veya açma; stüdyoda yapılır.',
   'Окрашивание, тонирование или осветление в студии.',
   1500, 90, false, true, 6);
