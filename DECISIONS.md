# Decisions

One line per judgement call made while building.

- The design reference files that were in the folder (DESIGN.md, theme.css, tokens.json, variables.css) moved to `docs/reference/`; the brief's section 4 is the source of truth.
- React 18, React Router 6 (BrowserRouter), Vite 5 and vitest 2, so `vite-plugin-pwa` 0.21 is fully supported.
- Every font subset the brief asks for exists in Fontsource (Inter and Geist Mono: latin, latin-ext, cyrillic; Plex Arabic: arabic), so no system fallbacks were needed.
- lucide-react 1.x dropped brand icons, so the Instagram glyph is a small inline SVG in `src/ui/icons.tsx`.
- Locales: en-GB (24-hour clock, Cyprus convention), ar with Latin digits (`ar-u-nu-latn`) so prices and times stay readable, tr-TR, ru-RU.
- Prices and times are wrapped in Unicode left-to-right isolates so "750 ₺" and "14:30" never reorder inside Arabic text.
- The language choice defaults to English (not the browser language), per the brief; an inline script in index.html applies the saved lang/dir before first paint.
- ESLint bans `toUpperCase`/`toLowerCase` so Turkish casing always goes through `toLocale*Case(lang)` or CSS `text-transform` with a `lang` attribute.
