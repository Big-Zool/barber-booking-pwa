# Decisions

One line per judgement call made while building.

- The design reference files that were in the folder (DESIGN.md, theme.css, tokens.json, variables.css) moved to `docs/reference/`; the brief's section 4 is the source of truth.
- React 18, React Router 6 (BrowserRouter), Vite 5 and vitest 2, so `vite-plugin-pwa` 0.21 is fully supported.
- Every font subset the brief asks for exists in Fontsource (Inter and Geist Mono: latin, latin-ext, cyrillic; Plex Arabic: arabic), so no system fallbacks were needed.
- lucide-react 1.x dropped brand icons, so the Instagram glyph is a small inline SVG in `src/ui/icons.tsx`.
