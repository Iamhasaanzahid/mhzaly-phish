# MHZALY build log

Dated entry after every working step. Times are the system clock on the build machine (America/New_York unless noted).

## 2026-12-18 09:19 EST — Tier 1: core checker
- Built the Vite + React 18 + TypeScript + Tailwind base, deterministic rule modules (PK-001..003, DOM-001..004, URL-001, DNS-001/002, COR-001) and the live DoH client (Cloudflare → Google fallback, 4 s timeout per attempt, max 3 domains).
- Added input preparation (8 KB UTF-8 cap, zero-width stripping, NFKC), indicator extraction, 2–3 traceable reasons, verdict card, "Kya karein", evidence ledger, DNS/indicator panels and sample inputs.
- Tested: `npx tsc --noEmit`, `npx vitest run` (55 tests across classify, rules, DNS and analyze), `npm run build`; deployed (originally to mhzaly.pages.dev; later moved to https://mhzaly-phish.pages.dev — see final entry).
- Committed as `692a03a` and tagged `tier1`.

## 2026-12-18 09:41 EST — Tier 2 (working step): language, history, share card and About
- Added `Language` toggle (Roman Urdu / اردو / English) with document `dir`/`lang` updates and persisted preference; full UI dictionary in `src/lib/i18n.ts`.
- Added localStorage history (max 50, deduplicated, clearable), safe clipboard helper, defanging utilities, canvas share card + Web Share API with PNG download fallback, and the About screen.
- Tested: `npx tsc --noEmit` clean, `npx vitest run` (55 tests passed), `npm run build` clean (initial JS 40.60 kB gzip + React 45.26 kB gzip).

## 2026-12-18 09:48 EST — Tier 2 exact copy, accuracy rules and fixture corpus
- Aligned all verdict headlines, SAFE guarantee line, "Kya karein" advice and PK-001/PK-002/DOM-001/DNS-001/DNS-ERR reason templates with the exact required copy; added 8000-character UI limit helpers and the localized empty/too-long error strings.
- Tightened accuracy: bundled public suffix list now includes gob.pk, fam.pk, web.pk, biz.pk; short brands require exact tokens (jazzy.com, mcbride.com safe); long brands allow edit distance <= 2 and substring matches after tokenizing on - _ . / and digits; shortener list is the documented 8 domains (wa.me excluded); DOM-002 ignores hyphenated words; DNS-002 only fires on resolving lookalikes; URL-001 scores credentials and raw-IP host separately; DANGEROUS now requires a strong finding as well as score >= 50.
- Added `tests/fixtures.ts` (15 fixtures marked Sample, reserved .example trap hosts) and `src/test/fixtures.test.ts`, plus `src/test/edge.test.ts` covering every required edge case.
- Tested: `npx tsc --noEmit` clean, `npx vitest run` (95 tests passed), `npm run build` clean.

## 2026-12-18 10:05 EST — Tier 2 exact UI, share card and component tests
- Rebuilt the check screen to the exact mobile spec: 560 px centred column with 16 px padding, 56 px header (emblem, MHZALY wordmark, "Phishing checker for Pakistan", language toggle), nav below the header, #05080F background with the 24 px cyan grid, #0B111E cards with rgba(148,163,184,0.14) borders.
- Checker: 140 px textarea at 16 px with the exact Roman placeholder, used/8000 counter, clear (x), 52 px "Check karein" button disabled when empty/loading, spinner + "Check ho raha hai...", 40 px horizontal Sample chips with the Sample prefix and exact labels, Ctrl/Cmd+Enter submit, exact empty/too-long errors, SIMULATED demo button.
- Result card: 20 px radius, 6 px verdict-colour left border, large icon, 28 px verdict word, JetBrains Mono score, `role="status"` + `aria-live="polite"`, up to 3 reasons at 16 px, SAFE guarantee line, Kya karein box, Share + full-width Show evidence.
- Evidence panel now expands with a height animation (disabled for reduced motion), shows the ledger table, DNS status labels (OK / NXDOMAIN / TIMEOUT / ERROR / Skipped), copyable indicators, a horizontal score waterfall and the exact provenance colours (LIVE SIGNAL #00F0FF, RULE MATCH #F59E0B, SIMULATED #A78BFA). It and the share modal are lazy-loaded chunks.
- Rewrote the share card to 1080 × 1350: verdict colour band, 96 px verdict word, up to 2 reasons at 44 px with character-level wrapping/ellipsis (long tokens cannot overflow), defanged indicators, "Checked with MHZALY" + mhzaly-phish.pages.dev footer; native share only when `navigator.canShare({ files })`, otherwise PNG download.
- Added the error boundary with the friendly fallback and "Dobara koshish karein"; exact footer privacy note + "Heuristic checker, not a guarantee" + "Built for Banao Express"; strict CSP/_headers (`default-src 'self'`, only Cloudflare/Google DoH allowed for connect-src) plus nosniff and no-referrer.
- Tests: added `src/test/tier2.test.ts` (defang/history/i18n/share-card wrapping and overflow), `src/test/errorBoundary.test.tsx` and `src/test/ui.test.tsx` (exact placeholder/counter/errors, clear, Ctrl+Enter, lazy evidence, provenance colours, simulated demo, RTL, share modal fallback and defanged copy). Total **124 tests** passing.

## 2026-12-18 10:10 EST — Tier 2 RDAP endpoint (Pages Function) + dev parity
- Added `functions/api/rdap.ts`: validates the `domain` parameter, only calls `https://rdap.org/domain/<domain>` (SSRF-safe), follows redirects, aborts after 4000 ms and returns `ok` / `not_available` / `unavailable` JSON with registration age and registrar. `wrangler pages functions build` compiles it successfully.
- Added a dev-only Vite middleware so `/api/rdap` behaves the same in `vite dev` and no longer produces a 404 console error locally.
- Added `src/test/rdap.test.ts` (domain validation, RDAP parsing, timeout, 404/HTTP/invalid-JSON mapping, same-origin browser client). Total tests now **124**.
- Browser-verified in Chromium at 360/390/768 px: no horizontal scroll, 56 px header, 140 px textarea, 52 px button, 40 px chips, 20 px card / 6 px border, 28 px verdict, RTL Urdu, evidence panel animation, 1080 × 1350 share PNG, history/About, and a clean console (no errors/warnings).
- Build: initial JS **36.11 kB gzip** + React **45.26 kB gzip** = **81.37 kB gzip** (budget 250 kB); lazy EvidencePanel 3.29 kB, ShareModal 5.25 kB, CSS 6.45 kB gzip.


## 2026-12-18 15:10 EST — Tier 3: evidence graph, Markdown report, simulated demo and domain move
- Discovered `mhzaly.pages.dev` belonged to the unrelated mhzaly shop-manager site. Restored its previous production deployment (`7c0974a0`, title `mhzaly — Shop Manager for Mobile, Mart & Pharmacy`) through the Cloudflare rollback API and verified it is live again. Created a new Pages project `mhzaly-phish` for this app and moved all site/share/report references to `https://mhzaly-phish.pages.dev`.
- Added `src/lib/graph.ts`: deterministic four-column evidence graph model (input → rules → live signals → verdict). Nodes are assigned non-overlapping rectangles inside the viewBox; edges move forward in column order; `getHighlightPath` returns ancestors + descendants for click/keyboard highlighting; node text is defanged and clipped.
- Added `src/components/EvidenceGraph.tsx`: SVG renderer with column headers, clickable/keyboard-accessible nodes (`role="button"`, `aria-pressed`), path highlighting (dimming off-path nodes/edges), 44 px zoom in/out/reset controls, pointer drag panning and clamped zoom (60–200%). Rendered inside the lazy evidence panel with reduced-motion-safe transitions.
- Added `src/lib/report.ts`: Markdown report builder. Every indicator, URL, domain, IP and evidence snippet is defanged; every non-empty line carries an explicit `[LIVE SIGNAL]`, `[RULE MATCH]` or `[SIMULATED]` provenance tag. Reports cover verdict/score/headline, reasons, Kya karein, rule ledger, DNS, RDAP, indicators and the footer; angle brackets are neutralised. Added "Copy Markdown report" to the evidence panel.
- Added Tier 3 tests: `src/test/tier3.test.ts` (7 tests: graph layout/no-overlap/edges/highlight path/empty graph/defang+clip; report provenance/defang/localisation/RDAP/truncation; offline demo fully SIMULATED) and `src/test/evidenceGraph.test.tsx` (3 tests: click/keyboard path highlight, zoom clamp/reset/pan, demo flow with graph + report button offline).
- Tested: `npx tsc --noEmit` clean; `npx vitest run` — **134 tests across 12 files, all passing**; `npm run build` — initial JS **36.26 kB gzip** + React **45.26 kB gzip** = **81.52 kB gzip** (budget ≤ 250 kB), lazy EvidencePanel 6.83 kB, ShareModal 5.25 kB, defang 0.62 kB, CSS 6.61 kB gzip.
- Deployed to the new `mhzaly-phish` Pages project: https://mhzaly-phish.pages.dev (deployment `5b859b38.mhzaly-phish.pages.dev`). Verified HTTP 200, correct title/assets, strict CSP (`connect-src 'self' https://cloudflare-dns.com https://dns.google`), `x-content-type-options: nosniff`, `referrer-policy: no-referrer`. `/api/rdap?domain=google.com` returns HTTP 200 `{"status":"unavailable","error":"RDAP upstream HTTP 403"}` (graceful; DOM-005 correctly does not fire). Verified `mhzaly.pages.dev` still serves the unrelated shop-manager app.
- Limitations recorded honestly: RDAP upstream rdap.org currently returns HTTP 403 from Cloudflare egress, so DOM-005 is covered by mocked unit tests but will not fire in live production until upstream access works; the UI/proxy report unavailable and never guess. Lighthouse was not run because the paired browser/extension is offline and headless Firefox cannot create a framebuffer in this environment; manual/automated checklist fallback is documented in README.
