// Generates placeholder images: barber photo, share image and app icons.
// Uses the locally installed Chrome or Edge through playwright-core (no browser download).
// Run: npm run assets   (add -- --force to also regenerate the barber placeholder)
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => join(root, 'public', p);
mkdirSync(out('img'), { recursive: true });
mkdirSync(out('icons'), { recursive: true });

const font = (file) => readFileSync(join(root, 'node_modules', file)).toString('base64');
const inter500 = font('@fontsource/inter/files/inter-latin-500-normal.woff2');
const inter400 = font('@fontsource/inter/files/inter-latin-400-normal.woff2');
const mono400 = font('@fontsource/geist-mono/files/geist-mono-latin-400-normal.woff2');

const css = `
@font-face { font-family: Inter; font-weight: 400; src: url(data:font/woff2;base64,${inter400}) format('woff2'); }
@font-face { font-family: Inter; font-weight: 500; src: url(data:font/woff2;base64,${inter500}) format('woff2'); }
@font-face { font-family: 'Geist Mono'; src: url(data:font/woff2;base64,${mono400}) format('woff2'); }
* { margin: 0; box-sizing: border-box; }
html, body { width: 100%; height: 100%; background: #040506; overflow: hidden; }
`;

const mark = (size) => `
<svg width="${size}" height="${size}" viewBox="0 0 32 32">
  <defs><clipPath id="t"><rect x="2" y="2" width="28" height="28" rx="8"/></clipPath></defs>
  <rect x="2" y="2" width="28" height="28" rx="8" fill="#ff6363"/>
  <g clip-path="url(#t)" fill="#040506" opacity=".9">
    <path d="M-2 22 L22 -2 L26 -2 L-2 26 Z"/><path d="M6 34 L34 6 L34 11 L11 34 Z"/>
  </g>
  <rect x="2.5" y="2.5" width="27" height="27" rx="7.5" fill="none" stroke="rgba(255,255,255,.35)"/>
</svg>`;

const atmosphere = `
<div style="position:absolute;inset:0;background:radial-gradient(80% 60% at 50% 26%, rgba(4,63,150,.7) 0%, rgba(6,18,37,.25) 55%, rgba(4,5,6,0) 100%)"></div>
<div style="position:absolute;left:50%;top:8%;width:760px;height:560px;margin-left:-380px;background:radial-gradient(closest-side,#63a1ff 0%,#143ca3 45%,rgba(2,25,59,0) 100%);filter:blur(38px);opacity:.55"></div>
<div style="position:absolute;left:50%;top:-30%;width:1100px;height:90%;transform:translateX(-50%) rotate(-35deg)">
  ${[8, 26, 46, 64, 82].map((x, i) => `<span style="position:absolute;top:0;left:${x}%;width:${[80, 120, 90, 130, 70][i]}px;height:100%;border-radius:999px;background:linear-gradient(180deg,#ff6363,rgba(255,99,99,0));filter:blur(40px);opacity:.55"></span>`).join('')}
</div>
<div style="position:absolute;inset:auto 0 0 0;height:40%;background:linear-gradient(180deg,rgba(4,5,6,0),#040506 92%)"></div>`;

const pages = {
  'img/og.jpg': {
    w: 1200,
    h: 630,
    html: `<div style="position:relative;width:1200px;height:630px;overflow:hidden">${atmosphere}
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;font-family:Inter;color:#fff;text-align:center">
        ${mark(96)}
        <div style="font-size:64px;font-weight:500;letter-spacing:.12em">AM BARBER</div>
        <div style="font-family:'Geist Mono';font-size:22px;letter-spacing:.12em;color:#9c9c9d">BARBER STUDIO · PRIVATE STUDIO · HOME SERVICE</div>
      </div></div>`,
  },
  'img/barber.jpg': {
    w: 800,
    h: 1000,
    html: `<div style="position:relative;width:800px;height:1000px;overflow:hidden;background:#07080a">
      <div style="position:absolute;left:50%;top:22%;width:900px;height:900px;margin-left:-450px;background:radial-gradient(closest-side,rgba(99,161,255,.45),rgba(20,60,163,.25) 45%,rgba(4,5,6,0));filter:blur(30px)"></div>
      <svg viewBox="0 0 800 1000" width="800" height="1000" style="position:absolute;inset:0">
        <defs>
          <linearGradient id="body" x1="0" x2="1"><stop offset="0" stop-color="#1d1e21"/><stop offset=".6" stop-color="#121316"/><stop offset="1" stop-color="#0d0e10"/></linearGradient>
          <linearGradient id="rim" x1="0" x2="1"><stop offset=".55" stop-color="rgba(255,99,99,0)"/><stop offset="1" stop-color="rgba(255,99,99,.5)"/></linearGradient>
          <filter id="soft"><feGaussianBlur stdDeviation="14"/></filter>
          <g id="fig">
            <ellipse cx="400" cy="372" rx="132" ry="160"/>
            <path d="M340 480 C345 560 340 600 330 640 L470 640 C460 600 455 560 460 480 Z"/>
            <path d="M110 1000 C118 790 240 636 400 630 C560 636 682 790 690 1000 Z"/>
          </g>
        </defs>
        <use href="#fig" fill="url(#body)"/>
        <g filter="url(#soft)" opacity=".9"><use href="#fig" fill="url(#rim)"/></g>
      </svg>
      <div style="position:absolute;inset:auto 0 0 0;height:30%;background:linear-gradient(180deg,rgba(7,8,10,0),#07080a)"></div>
      <div style="position:absolute;left:0;right:0;bottom:40px;text-align:center;font-family:'Geist Mono';font-size:18px;letter-spacing:.14em;color:#6a6b6c">PHOTO PLACEHOLDER</div>
    </div>`,
  },
};

const icon = (size, pad) => `<div style="width:${size}px;height:${size}px;background:#040506;display:grid;place-items:center;position:relative;overflow:hidden">
  <div style="position:absolute;inset:0;background:radial-gradient(70% 60% at 50% 30%, rgba(4,63,150,.6), rgba(4,5,6,0))"></div>
  <div style="position:relative">${mark(Math.round(size * (1 - pad * 2)))}</div></div>`;

const icons = {
  'icons/icon-192.png': [192, 0.12],
  'icons/icon-512.png': [512, 0.12],
  'icons/maskable-512.png': [512, 0.22],
  'icons/apple-touch-icon.png': [180, 0.14],
};

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' }).catch(() => chromium.launch({ channel: 'msedge' }));
const page = await browser.newPage();
const force = process.argv.includes('--force');
for (const [file, p] of Object.entries(pages)) {
  // never overwrite a real barber photo once one has been dropped in
  if (file === 'img/barber.jpg' && existsSync(out(file)) && !force) {
    console.log('kept', file, '(pass --force to regenerate the placeholder)');
    continue;
  }
  await page.setViewportSize({ width: p.w, height: p.h });
  await page.setContent(`<style>${css}</style>${p.html}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out(file), type: 'jpeg', quality: 86 });
  console.log('wrote', file);
}
for (const [file, [size, pad]] of Object.entries(icons)) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>${css}</style>${icon(size, pad)}`);
  await page.screenshot({ path: out(file), type: 'png' });
  console.log('wrote', file);
}
await browser.close();
