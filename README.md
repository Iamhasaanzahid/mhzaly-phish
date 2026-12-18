# MHZALY — Pakistani phishing checker

**Trap hai ya safe?** Paste a suspicious SMS, WhatsApp message, link, domain, IP or log. MHZALY gives a plain-language verdict in about 10 seconds — with 2–3 reasons, exact evidence, and a clear "Kya karein".

Built mobile-first (360 px tested) for Pakistan: fake JazzCash, Easypaisa, bank and NADRA messages are the everyday attack.

- **Live:** https://mhzaly-phish.pages.dev
- **Pages project:** `mhzaly-phish` (the unrelated shop-manager app on https://mhzaly.pages.dev was restored and left untouched)
- **Built for Banao Express**
- **No login. No analytics. No server-side text storage.**

## What it does

1. You paste text (up to 8 KB) into the browser.
2. Normalisation strips zero-width characters, handles Urdu script / Roman Urdu / English, and classifies the input as `URL`, `DOMAIN`, `IP`, `MESSAGE` or `LOG`.
3. Deterministic checks run **in your browser**:
   - `PK-001` brand lookalike (Levenshtein / subdomain / path squatting, official-domain whitelist)
   - `PK-002` Pakistani lure or urgency language + OTP/PIN/CNIC/card requests (negations excluded)
   - `PK-003` link shorteners or raw-IP links inside a lure
   - `DOM-001` punycode (`xn--`)
   - `DOM-002` high-entropy domain names
   - `DOM-003` excessive subdomain depth
   - `DOM-004` suspicious TLD (never `.pk` family)
   - `URL-001` credentials in URL or raw-IP host
4. Live checks run for at most **3 domains**:
   - DNS-over-HTTPS to `cloudflare-dns.com/dns-query`, fallback `dns.google/resolve`, 4 s timeout (`DNS-001` NXDOMAIN, `DNS-002` missing mail auth on a lookalike)
   - RDAP domain age through the same-origin `/api/rdap` Pages Function, 4 s timeout (`DOM-005` under 30 days)
   - If a lookup fails or times out, MHZALY says **check unavailable** and never guesses.
5. `COR-001` correlates findings across categories. The score is clamped to 0–100:
   - **0–24 SAFE** · **25–49 SUSPICIOUS** · **50–100 DANGEROUS**
   - DANGEROUS also requires a strong finding (brand, lure, URL credentials/raw IP, or brand domain signal); `DNS-001` alone never makes DANGEROUS.

Every finding carries a rule ID, points, exact evidence, and a provenance tag:

- `LIVE SIGNAL` — came from a live DNS / RDAP lookup (`#00F0FF`)
- `RULE MATCH` — deterministic rule, computed locally (`#F59E0B`)
- `SIMULATED` — scripted demo only (`#A78BFA`)

## What Tier 2 added

- **Exact mobile UI spec**: one centred column (max 560 px), 56 px header, 140 px textarea, `used / 8000` counter, clear (x), 52 px primary button, 40 px sample chips, 20 px verdict card with a 6 px coloured left border, 28 px verdict word, JetBrains Mono score, "Kya karein" box, animated evidence panel, exact footer.
- **Language toggle** (Roman Urdu / اردو / English) with RTL support and a persisted choice.
- **Local history** (max 50, deduplicated, clearable) and safe clipboard copy.
- **Share card** (1080 × 1350 PNG): verdict colour band, 96 px verdict word, up to 2 reasons at 44 px, defanged indicators, "Checked with MHZALY" + `mhzaly-phish.pages.dev`; Web Share with files when available, otherwise PNG download.
- **Error boundary** with a friendly "Dobara koshish karein" retry, lazy-loaded evidence/share code, and a dev/production `/api/rdap` proxy.
- **Accessibility**: `role="status"` + `aria-live="polite"`, 2 px cyan focus ring, 44 px touch targets, skip link, reduced-motion support.

## What Tier 3 adds

- **Evidence graph** (`src/lib/graph.ts`, `src/components/EvidenceGraph.tsx`): four fixed SVG columns — Input → Rules → Live signals → Verdict. Node rectangles never overlap and stay inside the viewBox; edges always move forward in column order. Clicking a node (or pressing Enter/Space) highlights its full path (ancestors + descendants) and dims the rest; verdict/input highlight everything. Zoom buttons (44 px, 60–200% clamped), reset, and pointer drag-to-pan. Node text is defanged and clipped so long URLs cannot overflow.
- **Markdown report** (`src/lib/report.ts`): "Copy Markdown report" in the evidence panel. Contains verdict, score, headline, reasons, "Kya karein", full rule ledger, DNS, RDAP, indicators and footer. Every URL/domain/IP/indicator/evidence snippet is defanged, angle brackets are neutralised, and every non-empty line starts with a provenance tag: `[LIVE SIGNAL]`, `[RULE MATCH]` or `[SIMULATED]`. A simulated demo report tags every line `[SIMULATED]`.
- **"Show me a trap" simulated demo**: fully offline and deterministic (`DEMO_OPTIONS` injects scripted DNS/RDAP and marks every finding/result `SIMULATED` in purple). Verdict: DANGEROUS 80 via `PK-001`, `PK-002`, `DNS-001`, `COR-001`.
- **Domain move**: this app now deploys to `https://mhzaly-phish.pages.dev`; the previous deployment of the unrelated shop-manager app on `mhzaly.pages.dev` was restored.

## 60-second demo script

| Time | Action | What to point out |
| --- | --- | --- |
| 0:00 | Open https://mhzaly-phish.pages.dev at 390 px | Single centred column, 56 px header, 140 px textarea, `0 / 8000` counter, disabled 52 px "Check karein" button, 40 px Sample chips. |
| 0:05 | Tap **Show me a trap** (SIMULATED badge) | Offline scripted demo → DANGEROUS, score **80/100**, 3 reasons, pink/purple SIMULATED provenance, "Kya karein" advice. |
| 0:15 | Tap **Show evidence** | Animated panel opens: score waterfall, **4-column evidence graph**, rule ledger, DNS NXDOMAIN, extracted indicators. |
| 0:22 | Tap **PK-001** in the graph; press **+**, drag background, press reset | Path Input → PK-001 → Verdict lights up in cyan; other nodes dim; graph zooms/pans without overlapping. |
| 0:32 | Tap **Copy Markdown report** | Paste to show defanged `hxxp[:]//…[.]example`, and every non-empty line tagged `[SIMULATED]` (or `[RULE MATCH]`/`[LIVE SIGNAL]` for real checks). |
| 0:42 | Switch language to **اردو** | Layout flips to RTL, Urdu Nastaliq copy renders, preference persists. |
| 0:48 | Paste `http://jazzcash-secure-verify.xyz/login` and tap **Check karein** | Real live check path: verdict, reasons, evidence, DNS status/timeout shown honestly; no guessing. |
| 0:55 | Tap **Share** | 1080 × 1350 PNG card (96 px verdict, 2 reasons at 44 px, defanged indicators); Web Share with files if available, otherwise PNG download. |

## Privacy

Your text is analysed in your browser and is never uploaded. Only **domain names** leave the device: to public DNS resolvers (Cloudflare / Google DoH) and to our same-origin RDAP proxy for domain age. Suspicious links are shown as plain text and are never made clickable. There is no HTML injection (`dangerouslySetInnerHTML` is not used anywhere), no analytics and no cookies. Local history and language preference stay in `localStorage` and can be cleared.

## Real vs heuristic

This is a heuristic checker, not a guarantee. It combines verifiable live signals (DNS records, RDAP registration age) with deterministic language and domain heuristics. False positives and false negatives are possible. Use it alongside common sense: never share an OTP, PIN or CNIC; verify through the bank/company's official website or helpline.

## Rules

| Rule | What it checks | Points |
| --- | --- | --- |
| `PK-001` | Brand lookalike on a non-official domain | +30 |
| `PK-002` | Lure/urgency language, or OTP/PIN request | +30 / +25 |
| `PK-003` | Shortener or raw-IP link used in a lure | +15 |
| `DOM-001` | Punycode domain | +15 |
| `DOM-002` | Entropy ≥ 3.8 and label ≥ 12 chars | +15 |
| `DOM-003` | Subdomain depth ≥ 4 | +10 |
| `DOM-004` | Suspicious TLD (never `.pk`) | +10 |
| `DOM-005` | RDAP age under 30 days (live) | +20 |
| `URL-001` | URL credentials or raw-IP host | +15 |
| `DNS-001` | NXDOMAIN from live DoH | +10 |
| `DNS-002` | Lookalike with no MX / SPF / DMARC (live) | +10 |
| `COR-001` | Findings in ≥ 2 categories | +10 |

Zero-point observations (`DNS-000`, `DNS-ERR`, `SAFE-001`, `SAFE-002`) keep the reason list honest and traceable.

## Benign baselines

`google.com`, `cloudflare.com`, `wikipedia.org`, `jazzcash.com.pk`, `nadra.gov.pk` and ordinary friendly messages must stay **SAFE** (covered by tests).

## Stack

Vite + React 18 + TypeScript (strict) + Tailwind CSS + Vitest. Fonts are self-hosted (Space Grotesk, JetBrains Mono, Noto Nastaliq Urdu). No cookies, no analytics; strict CSP in `public/_headers`.

## Commands

```bash
npm install
npm run dev          # local dev server (mirrors /api/rdap via Vite middleware)
npx tsc --noEmit     # type check
npx vitest run       # unit/component tests
npm run build        # production build in dist/
npm run deploy       # build + wrangler pages deploy dist --project-name mhzaly-phish --branch main
```

Or directly: `npx wrangler pages deploy dist --project-name mhzaly-phish --branch main`

## Tiers

- **Tier 1 (done)** — core checker: paste, verdict, reasons, "Kya karein", evidence panel, sample inputs, privacy note, live DoH, basic rules.
- **Tier 2 (done)** — exact mobile UI, share card + Web Share API, language toggle (Roman Urdu / Urdu / English with RTL), local history, copy, About, error boundary, RDAP proxy, strict headers.
- **Tier 3 (done)** — RDAP domain-age rule (`DOM-005`), evidence graph (4 columns, no overlaps, click path highlight, zoom/pan), "Show me a trap" simulated demo, Markdown report with defanged indicators and provenance tag on every line, new `mhzaly-phish.pages.dev` deployment.

## Verification (Tier 3 final)

### Commands

- `npx tsc --noEmit` — clean.
- `npx vitest run` — **134 tests across 12 files, all passing** (`classify`, `rules`, `dns`, `analyze`, `fixtures`, `edge`, `defang`/history/i18n/share card/rdap, `ui`, `errorBoundary`, `tier3`, `evidenceGraph`).
- `npm run build` — initial JS **36.26 kB gzip** (app) + **45.26 kB gzip** (React) = **81.52 kB gzip** (budget ≤ 250 kB). Lazy chunks: EvidencePanel **6.83 kB gzip**, ShareModal **5.25 kB gzip**, shared defang **0.62 kB gzip**; CSS **6.61 kB gzip**. Fonts are self-hosted swap `.woff2`.
- `wrangler pages deploy dist --project-name mhzaly-phish --branch main` — deployed; live at https://mhzaly-phish.pages.dev (preview alias https://5b859b38.mhzaly-phish.pages.dev).
- Live production checks (curl): HTTP 200, title `MHZALY — Pakistani phishing checker`, assets `index-Db6mY227.js`, `react-cxkclgJA.js`, `style-C09LO6r5.css`; strict CSP `default-src 'self'; connect-src 'self' https://cloudflare-dns.com https://dns.google; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'`; `x-content-type-options: nosniff`; `referrer-policy: no-referrer`; `/api/rdap?domain=google.com` → HTTP 200 `{"status":"unavailable","error":"RDAP upstream HTTP 403"}` (graceful, no guessing). `mhzaly.pages.dev` still serves the unrelated `mhzaly — Shop Manager for Mobile, Mart & Pharmacy` site.

### Per-tier audit table

| Tier | Check / fixture | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| 1 | `trap-sim-cnic` SIM block + CNIC + fake JazzCash | DANGEROUS, 80, `PK-001 PK-002 DNS-001 COR-001` | Same | **PASS** |
| 1 | `safe-google`, `safe-cloudflare`, `safe-wikipedia`, `safe-jazzcash`, `safe-nadra`, `safe-jazzcash-app`, friendly messages | SAFE, 0, no scoring rules | Same | **PASS** |
| 1 | `trap-bisp-shortener` BISP + bit.ly | DANGEROUS, 55, `PK-002 PK-003 COR-001` | Same | **PASS** |
| 1 | `otp-request-only` "Apna OTP bata dein" | SUSPICIOUS, 25, `PK-002` | Same | **PASS** |
| 1 | `punycode-jazzcsh` xn-- lookalike | DANGEROUS, 65, `PK-001 DOM-001 DNS-001 COR-001` | Same | **PASS** |
| 1 | `url-credentials-raw-ip` | SUSPICIOUS, 30, `URL-001` (two +15 findings) | Same | **PASS** |
| 1 | `trap-subdomain-trick` official brand as subdomain | DANGEROUS, 50, `PK-001 DNS-001 COR-001` | Same | **PASS** |
| 1 | Benign short-brand edge cases `jazzy.com`, `mcbride.com` | SAFE, 0 | Same | **PASS** |
| 1 | Tests at Tier 1 | 55 passing | 55 at the time; 134 now | **PASS** |
| 2 | Exact UI dimensions/copy/placeholder/clear/errors/Ctrl+Enter/RTL | Spec exact | Verified by `ui.test.tsx` (9 tests) and Chromium at 360/390/768 px before Tier 3 | **PASS** |
| 2 | Share card 1080 × 1350, 96 px verdict, 44 px reasons, max 2, defanged, footer | No overflow; `Checked with MHZALY` + site | Verified in `tier2.test.ts` (wrap/hard-break/overflow/footer, site now `mhzaly-phish.pages.dev`) | **PASS** |
| 2 | Defang schemes/domains/IPv4/IPv6, phone/CNIC readable | `hxxp[:]//…[.]example`, phone/CNIC unchanged | Verified | **PASS** |
| 2 | Error boundary fallback + "Dobara koshish karein" | Friendly retry | Verified by `errorBoundary.test.tsx` | **PASS** |
| 2 | Strict CSP / nosniff / no-referrer live | Exact header values | Verified via curl on production | **PASS** |
| 3 | Evidence graph layout | 4 columns; nodes in viewBox; zero overlaps; forward edges | Verified by `tier3.test.ts` (7 tests) | **PASS** |
| 3 | Evidence graph interaction | Click/keyboard highlights path (input↔node↔verdict), dims others; zoom 60–200% clamp; reset; pan | Verified by `evidenceGraph.test.tsx` (3 tests) | **PASS** |
| 3 | Markdown report | Defanged indicators/evidence, no raw `http(s)://`, provenance tag on every non-empty line, all `[SIMULATED]` for demo | Verified by `tier3.test.ts` | **PASS** |
| 3 | "Show me a trap" demo | Offline (fetch never called), DANGEROUS 80, `PK-001 PK-002 DNS-001 COR-001`, all `SIMULATED` | Verified by `analyze.test.ts`, `ui.test.tsx`, `tier3.test.ts`, `evidenceGraph.test.tsx` | **PASS** |
| 3 | RDAP proxy `/api/rdap` | Validates domain, 4 s timeout, returns `ok`/`not_available`/`unavailable`, never guesses | Verified by `rdap.test.ts` (8 tests); live returns graceful `unavailable` | **PASS** |
| 3 | `DOM-005` under-30-day rule | +20 LIVE SIGNAL when age < 30 days; never on unavailable/30+ days | Verified with mocked RDAP by `rules.test.ts` | **PASS** |
| 3 | Tests (final) | 134 passing | 134 passing across 12 files | **PASS** |
| 3 | Typecheck / build | Clean / initial JS ≤ 250 kB gzip | Clean / **81.52 kB gzip** initial JS | **PASS** |
| 3 | Live deployment | New project, HTTP 200, correct title/assets/headers, old site intact | https://mhzaly-phish.pages.dev; `mhzaly.pages.dev` unchanged shop manager | **PASS** |

### Checklist

- [x] Input block on paste/typing, rom/browser-first single column 360/390/768 px (verified in Chromium before Tier 3; CSS/Tailwind classes unchanged after).
- [x] 8 KB UTF-8 cap in library, `8000` character UI counter and exact over-limit/empty errors.
- [x] Zero-width stripping, input classification, no `dangerouslySetInnerHTML`, no `eval`, no inline handlers; no cookies/analytics.
- [x] Score clamp 0–100; verdict thresholds; DANGEROUS requires a strong finding; `DNS-001` never makes DANGEROUS alone.
- [x] All rules in Tier 1–3 implemented and unit tested; reasons 2–3 and traceable to finding IDs.
- [x] Live DoH Cloudflare → Google fallback, 4 s timeout per attempt, max 3 domains, parallel; honest `ok`/`nxdomain`/timeout/error display; verdict still renders on DNS failure.
- [x] Lazy evidence and share chunks; self-hosted swap fonts; initial JS 81.52 kB gzip.
- [x] Share card 1080 × 1350 with native file share only when `navigator.canShare` allows it, otherwise PNG download.
- [x] Evidence graph: 4 columns, no overlaps, click path highlight, zoom/pan, keyboard access, 44 px controls, reduced-motion-safe transitions.
- [x] "Show me a trap" demo labelled SIMULATED, fully offline and deterministic.
- [x] Markdown report: defanged indicators/evidence, provenance tag on every non-empty line, copy button.
- [x] Live production: HTTP 200, strict CSP, `nosniff`, `no-referrer`, `/api/rdap` graceful; `mhzaly.pages.dev` restored to the unrelated project.
- [x] README with 60-second demo script, live link, checklist, per-tier audit table, limitations.
- [ ] Automated Lighthouse scores (not run — see limitations below).

### Limitations and honest notes

- **Lighthouse not run in this environment.** The paired browser/extension is offline and the available headless Firefox cannot create a framebuffer (`RenderCompositorSWGL failed mapping default framebuffer`). The manual checklist above plus automated component tests and the Tier 2 Chromium 360/390/768 px verification serve as the fallback. Re-run Lighthouse against https://mhzaly-phish.pages.dev when a browser with network access is available.
- **RDAP upstream 403.** `/api/rdap` is live and returns HTTP 200, but `rdap.org` currently responds 403 from Cloudflare egress, so production returns `{"status":"unavailable","error":"RDAP upstream HTTP 403"}`. The UI/proxy report "check unavailable" and never infer a domain age; `DOM-005` is proven with mocked RDAP tests and will work automatically if upstream access recovers.
- **Heuristics are not a guarantee.** A SAFE verdict is not proof a message is harmless and DANGEROUS is not legal proof of fraud; false positives/negatives are possible. Never share OTP, PIN, CNIC or card numbers; verify via official channels.
- **Final Tier 3 visual browser pass pending.** Tier 3 graph/report code is covered by jsdom component tests and production curl checks; a real mobile browser visual pass was not possible in this session because the browser connection was offline.
