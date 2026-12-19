# MHZALY — Submission Form Answers

Ready-to-paste English answers built only from repository facts, fresh test/build runs and live checks on 2026-12-19 (EST). Character/word counts are shown under each block.

## 1. One-line tagline (max 100 characters)

> Trap hai ya safe? Paste any suspicious Pakistani SMS or link and know in seconds.

Character count: 81 / 100

## 2. Short description (max 300 characters)

> MHZALY is a free mobile-first phishing checker for Pakistan. Paste a suspicious SMS, WhatsApp message or link in Roman Urdu, Urdu or English and get a plain-language SAFE, SUSPICIOUS or DANGEROUS verdict with exact evidence and clear next steps in about 10 seconds. No login.

Character count: 275 / 300

## 3. Full description (about 200 words)

Pakistani phone users receive a constant stream of fake messages in Roman Urdu and Urdu script: "JazzCash account block", Easypaisa or bank verification alerts, NADRA and BISP prize or CNIC claims, parcel delivery notices and utility disconnection threats. They ask people to tap a lookalike link, share an OTP, PIN, CVV or CNIC, or pay a small fee, and many people see the same SMS with the same urgency. MHZALY is a free, mobile-first phishing checker built for this reality. A user pastes a suspicious SMS, WhatsApp message, link, domain, IP or log (up to 8 KB) and gets a plain-language SAFE, SUSPICIOUS or DANGEROUS verdict in about 10 seconds, with 2-3 reasons, exact defanged evidence, a 0-100 score and a clear "Kya karein" advice block in Roman Urdu, Urdu or English. Deterministic rules run in the browser, with live DNS and best-effort RDAP signals, an evidence panel, a defanged share card and optional opt-in AI explanations that never change the verdict. It helps ordinary users, families, students and small businesses pause and verify before clicking or sharing, and it is free to use with no login, no analytics and no server-side storage of the pasted message.

Word count: 197

## 4. How it works

Verdicts are decided by deterministic rules, not AI. In the browser, MHZALY normalises the pasted text (strips zero-width characters, handles Roman Urdu variants and Urdu script) and runs:

1. Detection: deterministic rules (PK-001 to PK-005, DOM-001 to DOM-005, URL-001, DNS-001/002, COR-001) produce findings with rule IDs, points and exact evidence.
2. Live signals: DNS over HTTPS checks (Cloudflare, Google fallback) and a same-origin `/api/rdap` lookup using registry RDAP found through the IANA bootstrap. If a lookup is unavailable (for example .pk has no RDAP service), the UI says so and never guesses.
3. Verdict: score 0-24 = SAFE, 25-49 = SUSPICIOUS, 50-100 = DANGEROUS (DANGEROUS also needs a strong finding).
4. Evidence panel: shows the rule ledger (rule ID, points, defanged evidence), DNS status, RDAP status, extracted indicators, score waterfall and a 4-column evidence graph.
5. Sharing and reports: an evidence-based share card (1080x1350 PNG or Web Share) and a Markdown report defang links/indicators and label non-AI lines with LIVE SIGNAL, RULE MATCH or SIMULATED and optional AI text as [AI-GENERATED].
6. Optional AI explanation: off by default, opt-in with consent; sends only a minimal structured payload (verdict, score, findings, indicators), never the raw message, and the answer is clearly labelled AI-GENERATED and never changes the verdict or score.
7. Privacy: no login, no analytics, no server-side text storage; analysis is mostly in the browser and the PWA shell can open offline.

## 5. Real vs heuristic vs AI (honest limits)

MHZALY is a heuristic checker, not a guarantee. Its rules are deterministic and its live DNS and RDAP signals are real checks, but they are best-effort: RDAP can be unavailable or unsupported (for example .pk has no RDAP service) and live checks depend on network access. Deterministic language and domain heuristics can produce false positives and false negatives, so treat the verdict as a strong hint alongside common sense. The optional AI explanation only rephrases existing findings in simpler language; it never decides the verdict, score or reasons, and its output is sanitised plain text. The built-in “Show me a trap” demo is fully SIMULATED: scripted offline DNS/RDAP, purple `SIMULATED` tags on every finding and the result, `0 live` in the evidence panel and no `LIVE SIGNAL` graph nodes.

## 6. Tech stack and architecture

- **Frontend:** Vite + React 18 + TypeScript (strict) + Tailwind CSS, mobile-first with 360 px layout tested; self-hosted fonts (Space Grotesk, JetBrains Mono, Noto Nastaliq Urdu).
- **Deterministic engine:** `src/lib/analyze.ts`, `src/lib/detect.ts`, `src/lib/brands.ts`, `src/lib/text.ts` — rules, scoring, normalization, indicators and defanging run client-side.
- **Live signals:** `src/lib/dns.ts` (DoH with Cloudflare to Google fallback) and `src/lib/rdap.ts` calling same-origin `/api/rdap`.
- **UI:** lazy-loaded EvidencePanel (rule ledger, DNS/RDAP, indicators, score waterfall, 4-column `EvidenceGraph`), ShareModal (1080x1350 card), ResultCard, HistoryView, AboutView; English, Roman Urdu and Urdu with RTL.
- **Pages Functions (`functions/api/`):** `/api/rdap` (registry RDAP via IANA bootstrap), `/api/explain`, `/api/ask`, `/api/ai-status`; same-origin checks, rate limiting, strict payload validation and output sanitization.
- **AI path:** Pages Function calls a separate private Cloudflare Worker, which calls Cloudflare Workers AI; no AI is required for the verdict and it is opt-in with consent.
- **PWA + privacy:** manifest, generated `dist/sw.js` offline app shell, strict CSP in `public/_headers`, no login, no analytics, no cookies, no server-side message storage.
- **Testing and releases:** Vitest suites (22 files, 241 tests), `scripts/fixture-audit.ts` (31/31), `scripts/check-pwa.mjs` (8/8), deployed on Cloudflare Pages `mhzaly-phish` at https://mhzaly-phish.pages.dev.

## 7. Built during the buildathon

- **First commit:** `692a03a` on 2026-12-18 at 19:19 PKT (stored as 2026-12-18T09:19:04-05:00 in git).
- **Commits:** 90 commits on `main` at release `v1.6.1` (`fdcc8ab`, public repo `Iamhasaanzahid/mhzaly-phish`), 91 after the docs-only verification notes commit; `7818ccd` was the earlier submission commit at 78 commits.
- **Tags:** `tier1`, `tier2`, `tier3`, `v1`, `v1.1`, `v1.2`, `v1.3`, `v1.4`, `v1.5`, `v1.6`, `v1.6.1`; release `v1.6.1` (`fdcc8ab`) is deployed live.
- **Honest AI note:** all application code in this repository was written during the buildathon window. AI explanations are served through a separate private Cloudflare Worker created on 2026-12-14 (outside this repo), which routes to Cloudflare Workers AI; the repo contains only the Pages Functions that call it.

## 8. Challenges and lessons (from BUILD_LOG.md)

1. **Domain collision:** `mhzaly.pages.dev` already served an unrelated shop-manager app. We discovered it during Tier 3, restored that app's previous deployment through rollback and moved MHZALY to its own `mhzaly-phish` Pages project, then moved every site, share-card and report reference.
2. **RDAP upstream HTTP 403:** the original rdap.org proxy returned HTTP 403 from Cloudflare egress, so `DOM-005` could not fire live. We replaced it with direct registry RDAP lookups discovered through the IANA bootstrap list, with safe redirects and timeouts, and the UI now states "unavailable" honestly when a TLD has no RDAP service (for example `.pk`).
3. **AI model returned no usable text:** an initial model returned a reasoning-only response with `content: null`. We traced the live failure, switched to a documented instruct model with thinking explicitly disabled, and added model fallback handling; AI remains optional and never affects scoring.
4. **Accessibility and test stability:** axe found `label-content-name-mismatch` on the brand, language, sample and demo buttons and sample chips were 40 px. We removed the mismatching `aria-label`s, raised chips to a 44 px minimum, and raised a flaky 5000 ms evidence-graph test timeout to 15000 ms. A later pass fixed graph-node accessible names (`aria-labelledby` from visible SVG text), removed the mismatching `.max-w-full` copy-button label, and added transparent graph-node hit areas ≥44×44 CSS px; fresh live axe now reports 0 violations in both the initial and result+evidence states at 360/390/768/1280 px (incomplete `color-contrast` nodes 30/30/30/42 manually reviewed at 5.80:1 minimum, all AA; 2 incomplete zoom-glyph checks reviewed).

## 9. What is next (only NOT BUILT items in the README feature table)

These five features are explicitly marked **NOT BUILT** in the README feature table and are the roadmap, not current features:

- **Share target** — accept shared text from other apps (`public/manifest.webmanifest` has no `share_target`; sharing is output-only today).
- **Short-link expansion (URL-003)** — follow shortened links to their destination; `PK-003` only detects shorteners in lure messages.
- **URLhaus (INT-001)** — external malicious-URL lookup.
- **Google Safe Browsing (INT-002)** — external reputation lookup.
- **QR scan** — camera QR scanning (camera is currently disabled by `Permissions-Policy`).

## 10. Notes for judges (max 120 words)

> Live: https://mhzaly-phish.pages.dev — open it on mobile or desktop, no login. In 60 seconds: tap the Sample chip "Fake JazzCash link", tap Check karein, open Show evidence, tap Share, then paste the Roman Urdu prize message "Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein: http://prize-claim.example/win", check it, and tap AI se samjhayein. In the repo, look at README.md, docs/SUBMISSION.md, BUILD_LOG.md, the 241 Vitest tests and `scripts/fixture-audit.ts` (31/31).

Word count: 70 / 120

## 11. Numbers to quote (fresh runs, 2026-12-19)

| Metric | Value | Source / when |
| --- | --- | --- |
| Vitest tests | **241 passed / 241**, 22 test files | `npx vitest run`, 2026-12-19 01:10 EST |
| Fixture audit | **31 / 31 PASS**, 0 FAIL (19 fixtures + 12 guard checks) | `npx vite-node scripts/fixture-audit.ts`, 2026-12-19 01:10 EST |
| PWA checks | **8 PASS / 0 FAIL** | `node scripts/check-pwa.mjs`, 2026-12-19 01:10 EST |
| Benign sweep | **42 / 42 SAFE (score 0)** — 16 legitimate domains + 26 harmless messages | local check script, 2026-12-19 01:10 EST |
| Type check | `npx tsc --noEmit` clean | 2026-12-19 01:10 EST |
| Production build | OK, initial JS **69.07 kB gzip** (`index-SOzCf4gD.js` 23.81 kB + React 45.26 kB; budget ≤ 250 kB) | `npm run build`, 2026-12-19 15:30 EST |
| Lighthouse (live, mobile default) | 3-run median: Performance **75** (range 74–77), Accessibility **100**, Best Practices **100**, SEO **91**; FCP 1,038 ms, LCP 1,038 ms, TBT 1,152.5 ms (range 997–1,260.5 ms), CLS 0. History: 71 → 88 → 89 → 74 (~1,208 ms) → 75 (dates/conditions in README); scores vary by run | Lighthouse 13.9.1 against https://mhzaly-phish.pages.dev (`v1.6.1`, `ffccb836`), 2026-12-19 15:33–15:34 EST |
| axe (live, WCAG 2.0/2.1 A/AA) | **0 violations** initial and **0 violations** result+evidence at 360/390/768/1280 px; incomplete `color-contrast` 30/30/30/42 nodes manually reviewed at **5.80:1 minimum** (all AA); 2 incomplete zoom-glyph `label-content-name-mismatch` reviewed (descriptive `Zoom out`/`Zoom in` names); graph-node hit areas **≥44×44 CSS px** (min 55.3×52.1 at 360) | headless Chromium/Brave + axe-core against live site, 2026-12-19 15:31–15:33 EST |
| Live status | https://mhzaly-phish.pages.dev HTTP **200**; `/api/ai-status` HTTP 200 `{"enabled":true}` | curl, 2026-12-19 01:12 EST |
| Live smoke inputs | 6/6 benign SAFE 0; 6/6 scam inputs SUSPICIOUS or DANGEROUS | headless browser against live site, 2026-12-19 01:12 EST |
| Rules | PK-001–PK-005, DOM-001–DOM-005, URL-001, DNS-001/002, COR-001 (+ zero-point DNS-000/DNS-ERR/SAFE-001/SAFE-002) | README rules table |
| License | MIT © 2026 mhzaly | `LICENSE` |
