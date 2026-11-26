// Walks every screen in all four languages at 390px and 1280px and saves screenshots
// to docs/screens/. Also reports horizontal overflow and clipped tab-bar labels.
// Needs the dev server running (npm run dev). Uses the local Chrome/Edge via playwright-core.
// Run: npm run screens            (SCREENS_URL=http://localhost:5173 by default)
import { chromium } from 'playwright-core';
import { mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.SCREENS_URL ?? 'http://localhost:5173';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'screens');
const LANGS = (process.env.SCREENS_LANGS ?? 'en,ar,tr,ru').split(',');
const WIDTHS = (process.env.SCREENS_WIDTHS ?? '390,1280').split(',').map(Number);
const ONLY = process.env.SCREENS_ONLY?.split(',');

// a partial run (SCREENS_ONLY) replaces just its own files
if (!ONLY) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' }).catch(() => chromium.launch({ channel: 'msedge' }));
const problems = [];

/** Helpers that run inside the page. */
async function session(page, who) {
  await page.evaluate((email) => {
    const db = JSON.parse(localStorage.getItem('amb.mock.db.v1'));
    if (!email) return localStorage.removeItem('amb.mock.session');
    const u = db.users.find((x) => x.email === email);
    localStorage.setItem('amb.mock.session', u.id);
  }, who);
}

async function draft(page, step, mode = 'studio') {
  await page.evaluate(
    ({ step, mode }) => {
      const db = JSON.parse(localStorage.getItem('amb.mock.db.v1'));
      const svc = db.services.find((s) => s.name_en === 'Fade');
      // a Wednesday about a week out, 16:30 studio time
      const now = new Date();
      const d = new Date(now.getTime() + 6 * 86400000);
      while (d.getUTCDay() !== 3) d.setUTCDate(d.getUTCDate() + 1);
      const day = d.toISOString().slice(0, 10);
      const slot = new Date(`${day}T16:30:00+02:00`).toISOString();
      sessionStorage.setItem(
        'amb.book.draft',
        JSON.stringify({ mode, serviceId: svc.id, day, slot, address: mode === 'home' ? 'Sample street 12, flat 3, Famagusta' : '', note: '', useReward: false, step }),
      );
    },
    { step, mode },
  );
}

async function lastBooking(page) {
  await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('amb.mock.db.v1'));
    const me = localStorage.getItem('amb.mock.session');
    const b = db.bookings.filter((x) => x.customer_id === me && x.status === 'booked').at(-1);
    const s = db.services.find((x) => x.id === b.service_id);
    sessionStorage.setItem('amb.book.last', JSON.stringify({ ...b, service: s }));
  });
}

const SCREENS = [
  { name: 'home', path: '/' },
  { name: 'login', path: '/login', who: null },
  { name: 'reset', path: '/reset', who: null },
  { name: 'book-1-where', path: '/book', before: (p) => draft(p, 0, null) },
  { name: 'book-2-service-home', path: '/book', before: (p) => draft(p, 1, 'home') },
  { name: 'book-3-day', path: '/book', before: (p) => draft(p, 2) },
  { name: 'book-4-time', path: '/book', before: (p) => draft(p, 3) },
  { name: 'book-5-address', path: '/book', before: (p) => draft(p, 4, 'home') },
  { name: 'book-6-confirm-signed-out', path: '/book', who: null, before: (p) => draft(p, 4) },
  { name: 'book-6-confirm-reward', path: '/book', who: 'leyla@example.test', before: (p) => draft(p, 4) },
  { name: 'confirmed', path: '/confirmed', who: 'dmitri@example.test', before: lastBooking },
  { name: 'bookings', path: '/bookings', who: 'dmitri@example.test' },
  { name: 'profile', path: '/profile', who: 'leyla@example.test' },
  { name: 'profile-owner', path: '/profile', who: 'owner@ambarber.test' },
  { name: 'admin-agenda', path: '/admin', who: 'owner@ambarber.test', after: (p) => p.locator('input[role=switch]').first().check({ force: true }) },
  { name: 'admin-clients', path: '/admin/clients', who: 'owner@ambarber.test' },
  { name: 'admin-services', path: '/admin/services', who: 'owner@ambarber.test' },
  { name: 'admin-settings', path: '/admin/settings', who: 'owner@ambarber.test' },
].filter((s) => !ONLY || ONLY.includes(s.name));

for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  // first load seeds the mock database
  await page.goto(BASE + '/');
  await page.waitForFunction(() => !!localStorage.getItem('amb.mock.db.v1'));

  for (const lang of LANGS) {
    for (const sc of SCREENS) {
      await page.evaluate((l) => localStorage.setItem('amb.lang', l), lang);
      await session(page, sc.who === undefined ? 'leyla@example.test' : sc.who);
      if (sc.before) await sc.before(page);
      await page.goto(BASE + sc.path);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1300);
      if (sc.after) {
        await sc.after(page).catch(() => {});
        await page.waitForTimeout(700);
      }
      // scroll through once so every scroll-reveal section has played
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 60));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(700);

      const check = await page.evaluate(() => {
        const out = [];
        if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push(`horizontal overflow ${document.documentElement.scrollWidth}px`);
        document.querySelectorAll('nav a span:last-child').forEach((el) => {
          if (el.scrollWidth > el.clientWidth + 1) out.push(`clipped tab label "${el.textContent}"`);
        });
        return { out, dir: document.documentElement.dir, lang: document.documentElement.lang };
      });
      if (check.lang !== lang) problems.push(`${lang}/${width}/${sc.name}: html lang is ${check.lang}`);
      for (const msg of check.out) problems.push(`${lang}/${width}/${sc.name}: ${msg}`);

      const file = join(OUT, `${lang}-${width}-${sc.name}.jpg`);
      await page.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 72 });
      process.stdout.write('.');
    }
  }
  await context.close();
}
await browser.close();
console.log(`\nSaved screenshots to docs/screens/`);
if (problems.length) {
  console.log('Problems:\n' + [...new Set(problems)].join('\n'));
  process.exitCode = 1;
} else console.log('No overflow, clipping or language problems found.');
