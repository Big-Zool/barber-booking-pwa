import type { Hours, Service, Settings } from './types';

/**
 * Seed data for mock mode (the SQL seed in supabase/migrations mirrors it).
 * Prices are placeholders the owner replaces in the dashboard.
 */
export const SEED_SERVICES: Omit<Service, 'id'>[] = [
  {
    name_en: "Men's cut",
    name_ar: 'قصّة رجالية',
    name_tr: 'Erkek saç kesimi',
    name_ru: 'Мужская стрижка',
    desc_en: 'Consultation, cut and style, finished with a hot towel.',
    desc_ar: 'استشارة وقصّ وتصفيف، مع منشفة ساخنة في النهاية.',
    desc_tr: 'Danışma, kesim ve şekillendirme; sıcak havluyla biter.',
    desc_ru: 'Консультация, стрижка и укладка, в конце — горячее полотенце.',
    price: 500,
    duration_min: 30,
    home_ok: true,
    active: true,
    sort: 1,
  },
  {
    name_en: 'Fade',
    name_ar: 'تدريج (فيد)',
    name_tr: 'Fade',
    name_ru: 'Фейд',
    desc_en: 'Skin or low fade, blended by hand and sharpened at the edges.',
    desc_ar: 'تدريج من الجلد أو منخفض، ممزوج يدويًا بحواف حادة.',
    desc_tr: 'Sıfır ya da alçak fade, elle geçişli ve keskin hatlı.',
    desc_ru: 'Фейд от кожи или низкий, ручной переход и чёткий контур.',
    price: 600,
    duration_min: 45,
    home_ok: true,
    active: true,
    sort: 2,
  },
  {
    name_en: 'Beard',
    name_ar: 'تهذيب اللحية',
    name_tr: 'Sakal',
    name_ru: 'Борода',
    desc_en: 'Shape, line-up and hot towel.',
    desc_ar: 'تشكيل وتحديد ومنشفة ساخنة.',
    desc_tr: 'Şekil, kontür ve sıcak havlu.',
    desc_ru: 'Форма, контур и горячее полотенце.',
    price: 300,
    duration_min: 20,
    home_ok: true,
    active: true,
    sort: 3,
  },
  {
    name_en: 'Cut + beard',
    name_ar: 'قصّة + لحية',
    name_tr: 'Saç + sakal',
    name_ru: 'Стрижка + борода',
    desc_en: 'The full refresh in one sitting.',
    desc_ar: 'تجديد كامل في جلسة واحدة.',
    desc_tr: 'Tek seansta komple yenilenme.',
    desc_ru: 'Полное обновление за один визит.',
    price: 750,
    duration_min: 50,
    home_ok: true,
    active: true,
    sort: 4,
  },
  {
    name_en: 'Child under 12',
    name_ar: 'قصّة أطفال (دون 12)',
    name_tr: 'Çocuk (12 yaş altı)',
    name_ru: 'Детская (до 12 лет)',
    desc_en: 'A patient, quick cut for young clients.',
    desc_ar: 'قصّة سريعة وبصبر للعملاء الصغار.',
    desc_tr: 'Küçük müşteriler için sabırlı ve hızlı bir kesim.',
    desc_ru: 'Быстрая и спокойная стрижка для юных клиентов.',
    price: 400,
    duration_min: 30,
    home_ok: true,
    active: true,
    sort: 5,
  },
  {
    name_en: 'Colour or bleach',
    name_ar: 'صبغة أو تفتيح',
    name_tr: 'Boya veya açma',
    name_ru: 'Окрашивание или осветление',
    desc_en: 'Colour, toning or bleach, done at the studio.',
    desc_ar: 'صبغ أو تنغيم أو تفتيح، في الاستوديو.',
    desc_tr: 'Boya, tonlama veya açma; stüdyoda yapılır.',
    desc_ru: 'Окрашивание, тонирование или осветление в студии.',
    price: 1500,
    duration_min: 90,
    home_ok: false,
    active: true,
    sort: 6,
  },
];

/** Monday to Saturday 08:00–21:00, Sunday closed. 0 = Sunday. */
export const SEED_HOURS: Hours[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  is_open: weekday !== 0,
  open_time: '08:00',
  close_time: '21:00',
}));

export const SEED_SETTINGS: Settings = {
  home_enabled: true,
  travel_fee: 200,
  home_buffer_min: 30,
  slot_step_min: 15,
  days_ahead: 30,
  loyalty_target: 5,
  barber_name: 'Adam M.',
  bio: 'Precise cuts, clean fades and a calm half hour in the chair. Book a slot at the studio, or I bring the full kit to you.',
  studio_address: 'Studio address, Famagusta',
  city: 'Famagusta',
  instagram: 'ambarber',
  phone: '+90 533 000 00 00',
};

/** Mock-mode accounts. Local demo credentials only; they never reach a server. */
export const DEMO_ACCOUNTS = {
  owner: { email: 'owner@ambarber.test', password: 'owner-demo', full_name: 'Adam M.', phone: '+90 533 000 00 00' },
  clients: [
    { email: 'leyla@example.test', password: 'client-demo', full_name: 'Leyla Aydın', phone: '+90 533 000 00 11' },
    { email: 'dmitri@example.test', password: 'client-demo', full_name: 'Dmitri Volkov', phone: '+90 533 000 00 22' },
  ],
} as const;
