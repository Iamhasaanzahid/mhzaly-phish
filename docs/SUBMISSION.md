# MHZALY — Final Submission Pack (Banao Express buildathon)

**Links**

- **Live:** https://mhzaly-phish.pages.dev
- **Repo:** https://github.com/Iamhasaanzahid/mhzaly-phish (GitHub visibility: **PUBLIC**, verified with `gh repo view --json visibility,url` on 2026-12-19 00:06 EST)
- **Pages project:** `mhzaly-phish`
- **Built for Banao Express**
- **Demo video (YouTube, unlisted):** https://youtu.be/fBtPyozIANU
- **Day 2 build clip (YouTube, unlisted):** https://youtu.be/LVMu0optMAk
- **Screenshot:** `docs/screenshot-1600x1000.png` (1600×1000 live-site capture, refreshed 2026-12-19 09:34 EST against the current production UI after a real check of `Foran verify karein: http://jazzcash-verify-now.example/login` → DANGEROUS 80/100, showing the verdict card/actions)

All facts below come from this repository, a fresh local test/build run on 2026-12-19, real headless Chromium/Brave runs against the live site, and `git log` output generated from this repo. Production AI facts were traced from the Pages Functions in `functions/api/` and the source of the separate deployed private Cloudflare Worker `ollama-cloud.mhzaly.workers.dev` (outside this repo).

## 2-sentence description

MHZALY is a mobile-first phishing checker built for Pakistan that turns a pasted suspicious SMS, WhatsApp message, link, domain, IP or log into a plain-language SAFE, SUSPICIOUS or DANGEROUS verdict in about 10 seconds, with 2–3 reasons, exact evidence and clear next steps. It combines deterministic browser-side rules with live DNS and best-effort RDAP domain-age checks, plus optional opt-in AI explanations labelled `AI-GENERATED`.

## 5-sentence summary (what it does and why it matters for Pakistan)

1. Pakistanis receive fake JazzCash, Easypaisa, bank, NADRA, parcel, utility and prize-scam messages every day, often in Roman Urdu or Urdu script, asking people to click a link, share an OTP/PIN/CNIC/card detail or pay a fee.
2. MHZALY normalises and classifies the pasted text in the browser, runs deterministic phishing rules locally, and sends only domain names to public DNS-over-HTTPS resolvers (Cloudflare, falling back to Google) and its same-origin RDAP proxy for best-effort live signals.
3. Every result shows a 0–100 risk score, a verdict (0–24 SAFE, 25–49 SUSPICIOUS, 50–100 DANGEROUS), 2–3 plain-language reasons, exact defanged evidence, a provenance tag (`LIVE SIGNAL`, `RULE MATCH` or `SIMULATED`) and a clear “Kya karein” advice block in Roman Urdu, Urdu or English.
4. Users can inspect the evidence graph and score waterfall, copy a Markdown report, make a defanged complaint report, share a 1080×1350 verdict card, forward advice to family, keep local history, install the PWA for offline local rules, and optionally request an AI explanation or follow-up Q&A.
5. Because everyday Pakistani scams target OTP, PIN, CNIC and card details through lookalike links, a fast local-first checker with honest evidence and no upload of the pasted message helps people pause and verify before clicking or sharing, while clearly stating that it is a heuristic helper and not a guarantee.

## Feature status (matches README feature table exactly)

| Feature | Status | Evidence / note |
| --- | --- | --- |
| Share target | NOT BUILT | `public/manifest.webmanifest` has no `share_target`; sharing is output-only (share card + Web Share) and input is paste/clipboard. |
| Short link expansion (URL-003) | NOT BUILT | No `URL-003` rule or redirect-expansion lookup; `PK-003` only detects shortened links in a lure message. |
| URLhaus (INT-001) | NOT BUILT | No URLhaus lookup or integration in `src/` or `functions/`. |
| Google Safe Browsing (INT-002) | NOT BUILT | No Safe Browsing lookup or integration in `src/` or `functions/`. |
| QR scan | NOT BUILT | No camera QR scanner or image decoder; `Permissions-Policy` disables camera. |
| Urdu-script detection | ACTIVE | `src/lib/text.ts` (`normalizeUrduForMatchWithMap`) + Urdu-script lure/request terms in `PK-002`; covered by `upgrade1.test.ts` and `edge.test.ts`. |
| PK-004 | ACTIVE | Local Pakistani scam patterns in `src/lib/detect.ts` / `src/lib/analyze.ts`; covered by `upgrade2.test.ts` and fixture `trap-bisp-shortener`. |
| PK-005 | ACTIVE | Prize/money claim without a link in `src/lib/detect.ts` / `src/lib/analyze.ts`; covered by `upgrade6.test.ts` and prize fixtures. |
| PWA | ACTIVE | `public/manifest.webmanifest`, generated `dist/sw.js`, offline shell; `scripts/check-pwa.mjs` 8/8 and `upgrade4.test.tsx`. |
| AI explain | ACTIVE | `POST /api/explain`, opt-in consent, `AI-GENERATED` label; live via Cloudflare Pages Function → private Cloudflare Worker → Cloudflare Workers AI (`mistral-small-24b`, fallback `llama-3.3-70b`). |
| AI ask | ACTIVE | `POST /api/ask`, structured findings + typed question only; live via the same path, Q&A model `llama-3.3-70b` with fallback `mistral-small-24b`. |

**NOT CONFIGURED:** none. No listed feature is `NOT CONFIGURED`. Every ACTIVE feature is deployed on https://mhzaly-phish.pages.dev.

## Real vs heuristic vs AI

- **Real / live signals (best effort):**
  - DNS-over-HTTPS via `cloudflare-dns.com/dns-query`, fallback `dns.google/resolve`, 4 s timeout, at most 3 domains per check. Failures/timeouts show “check unavailable” and are never guessed.
  - RDAP domain age through the same-origin `/api/rdap` Pages Function: fetches the IANA RDAP bootstrap list (`https://data.iana.org/rdap/dns.json`, cached 10 minutes), picks the TLD's registry service, requests `{base}domain/{domain}` with a fixed User-Agent, blocks redirects to private hosts, and times out after 4 s. **RDAP is best effort and may be unavailable**; TLDs without an RDAP service in the bootstrap list (including `.pk`) return `unavailable` (`{"status":"unavailable","error":"No RDAP service for .pk"}`).
- **Deterministic rules decide the verdict and score:** browser-side rules `PK-001`–`PK-005`, `DOM-001`–`DOM-005`, `URL-001`, `DNS-001`/`DNS-002`, `COR-001` and zero-point observations compute points; score is clamped 0–100 (0–24 SAFE, 25–49 SUSPICIOUS, 50–100 DANGEROUS), with DANGEROUS requiring a strong finding. The rules are heuristic pattern/domain/language detectors, not a guarantee — false positives and false negatives are possible.
- **AI only explains, never decides:** `AI se samjhayein` is opt-in and off by default, requires first-use consent, and only explains the existing deterministic findings in simple Roman Urdu + one English sentence. Output is sanitized plain text capped at 600 characters (Markdown link/image syntax is stripped and `javascript:`/`data:`/`vbscript:`/`file:` schemes are neutralised), rendered as `AI-GENERATED`, and excluded from scoring and the verdict; `POST /api/ask` follow-up answers are also labelled `AI-GENERATED` and never change the verdict/score. Only structured findings are sent (`verdict`, `score`, findings with ruleId/title/defanged evidence snippet, defanged indicators); follow-up Q&A also sends only the sanitized short typed question. **The pasted message and history are never sent**; the strict request schema rejects extra fields (e.g. pasted text) with `400 invalid_payload`.
- **Production AI request path (traced, truthful processors):** Browser → same-origin Cloudflare Pages Function (`POST /api/explain` or `POST /api/ask` on `mhzaly-phish.pages.dev`) → server-side `POST https://ollama-cloud.mhzaly.workers.dev/api/chat` with `Authorization: Bearer $AI_GATEWAY_TOKEN` → private Cloudflare Worker `ollama-cloud` (same Cloudflare account) → `env.AI.run` on **Cloudflare Workers AI**. Models: explanations use `mistral-small-24b` = `@cf/mistralai/mistral-small-3.1-24b-instruct` (Mistral Small 3.1 24B, model by Mistral AI) with fallback `llama-3.3-70b` = `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (Llama 3.3 70B, model by Meta); Q&A uses `llama-3.3-70b` with fallback `mistral-small-24b`. Inference runs on Cloudflare Workers AI on Cloudflare's network; our code does not call Mistral AI, Meta or Google APIs directly. **Cloudflare AI Gateway is not in the request path** (the legacy `AI_GATEWAY_*` env/secret names point to the private Cloudflare Worker). Cloudflare's Workers AI data-usage docs state zero data retention for standard inference and no training on Customer Content (operational metadata may be retained).
- **Separate Worker + buildathon note (exactly true):** AI explanations are served by a **separate Cloudflare Worker** (`ollama-cloud`, `ollama-cloud.mhzaly.workers.dev`) that calls Cloudflare Workers AI; it was **created 2026-12-14** — `npx wrangler deployments list --name ollama-cloud` shows the earliest recorded deployment `Created: 2026-12-14T21:14:53.065Z` — while **the app code in this repo was built during the buildathon window** (first commit `2026-12-18T09:19:04-05:00`, see timeline below).

## Build timeline (all times PKT; real git timestamps, nothing back-dated)

- **Buildathon window start:** Thu 17 Dec 2026, 22:00 PKT (`2026-12-17T17:00:00Z`).
- **First commit:** `692a03a` at **2026-12-18 19:19 PKT** (`2026-12-18T09:19:04-05:00`) — Tier 1: core phishing checker (rules, live DNS, verdict and evidence UI).
- **Latest release tag:** `v1.6.1` on `fdcc8ab` — deployed live. Later commits on `main` are docs-only (provenance/axe verification notes) and do not change the deployed build.
- **How the history is organised:** feature work is in named commits. A 5-minute auto-push timer also creates small `auto-sync` backup commits; those are just cloud backups, not features.

### Tags

| Tag | When (PKT) | Commit | Milestone |
| --- | --- | --- | --- |
| `tier1` | 2026-12-18 19:19 | `692a03a` | Core checker: rules, live DNS, verdict and evidence UI |
| `tier2` | 2026-12-18 20:14 | `8904da6` | Exact mobile UI, share card, error boundary, RDAP proxy, UI tests |
| `tier3` | 2026-12-19 01:10 | `c3e67b1` | Evidence graph, Markdown report, simulated demo, move to `mhzaly-phish` |
| `v1` | 2026-12-19 02:54 | `be02215` | README and verification pass |
| `v1.1` | 2026-12-19 03:53 | `148ad36` | Optional AI explain, final checks, deploy |
| `v1.2` | 2026-12-19 04:03 | `7ac6fb3` | AI gateway, follow-up Q&A, desktop polish |
| `v1.3` | 2026-12-19 08:38 | `7b75e61` | Smarter grounded AI: rule guide, per-task routing, fallback |
| `v1.4` | 2026-12-19 09:03 | `12b2d39` | Accuracy pass: RDAP honesty, feature status, AI privacy, abuse limits |
| `v1.5` | 2026-12-19 10:09 | `7edb6da` | Final release pass: lazy-loaded chunks, 69.07 kB gzip, Lighthouse, public repo |
| `v1.6` | 2026-12-19 11:12 | `9bcfcf3` | Accessibility, sanitizer, truthful DOM-005, scam gaps, license, submission docs |
| `v1.6.1` | 2026-12-20 01:31 | `fdcc8ab` | Demo provenance fix, axe label/hit-area/SVG spacing fixes, docs honesty, redeploy |

### Selected commits (feature work)

- `692a03a` — Tier 1: core phishing checker (first commit)
- `f3fefd7` — Tier 2: language toggle, local history, share card and About screen
- `c3e67b1` — Tier 3: evidence graph, Markdown report, simulated demo
- `48f6cf9` — Upgrade 1: Urdu-script `PK-002` detection
- `3dde754` — free-spelled Roman Urdu normalization + `PK-005`
- `7b75e61` — v1.3: smarter grounded AI with fallback routing
- `0c651cd` — performance pass: lazy-load non-first-screen code, defer service worker
- `09d0b63` — accessibility: 44 px sample chips and label-in-name names
- `98c8a44` — AI output sanitizer: strip Markdown links, neutralize URL schemes
- `e512ad2` — truthful DOM-005 wording, report JSDoc, test timeout fix
- `c843007` — scam gaps: OTP/CVV/password requests, task groups, Faysal Bank
- `e24df09` — MIT LICENSE
- `9bcfcf3` — v1.6 release docs and tag
- `7818ccd` — submission form answers (`docs/FORM_ANSWERS.md`)
- `47a057c` — final doc/JSDoc tidy-up

## 60-second demo script for judges

The built-in **“Show me a trap”** button is a **fully SIMULATED** demo: it is offline and deterministic, injects scripted DNS/RDAP through `DEMO_OPTIONS`, marks every finding and the result `SIMULATED` in purple, shows `0 live` in the evidence panel and places no `LIVE SIGNAL` nodes in the evidence graph. The sample-chip checks below are real deterministic checks, not part of the simulated demo.

| Time | Action | What to point out |
| --- | --- | --- |
| 0:00 | Open https://mhzaly-phish.pages.dev (mobile width 360/390 px works; desktop layout also supported) | Mobile-first checker; no login; plain-text input only. |
| 0:05 | Tap the sample chip **Sample: Fake JazzCash link** (fills `Foran verify karein: http://jazzcash-verify-now.example/login`), then tap **Check karein** | Real deterministic check runs (not a scripted demo): verified live result **DANGEROUS / 80** with `PK-001` brand lookalike, `PK-002` lure/verify request, live DNS on the reserved `.example` host shown honestly, and “Kya karein” advice. |
| 0:18 | Tap **Show evidence** | Evidence panel opens with score waterfall, 4-column evidence graph, rule ledger with exact defanged evidence, DNS result and extracted indicators. |
| 0:28 | Tap **Share** | 1080×1350 verdict card preview opens (defanged indicators, reasons, “Checked with MHZALY”); share via Web Share/file or download PNG. Close it. |
| 0:36 | Clear, paste the Roman Urdu prize-scam sample `Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein: http://prize-claim.example/win`, and tap **Check karein** | Expected **DANGEROUS / 75** with `PK-002`, `PK-005` prize/money claim, live `DNS-001` on `.example` and `COR-001`; reasons and evidence shown in plain Roman Urdu/English. |
| 0:48 | Tap **AI se samjhayein**, read the consent line (names Cloudflare Workers AI — Mistral Small / Meta Llama — via the private Cloudflare Worker; pasted message is not sent), tap **Haan, samjhayein** | Optional AI explanation appears in a purple **`AI-GENERATED`** card; verdict/score/reasons are unchanged. If the AI upstream is unavailable, the exact failure line `AI abhi available nahi, baaqi check theek hai` is shown and the deterministic result stays intact. |
| 0:56 | Optionally type a follow-up such as `Kya main bank ko call karun?` in **Aur poochein** and send | Follow-up `POST /api/ask` sends only structured findings + the typed question; answer is labelled `AI-GENERATED`, tells the user to use the official number printed on their bank card or the bank’s official website, and gives no phone number/SIM advice. |

## Test and build numbers (fresh runs: 2026-12-19, 00:05–01:14 EST)

- `npx tsc --noEmit` — clean, no type errors.
- `npx vitest run` — **241 tests across 22 test files passed** (`classify`, `rules`, `dns`, `analyze`, `fixtures`, `edge`, `rdap`, `tier2`, `tier3`, `ui`, `errorBoundary`, `evidenceGraph`, `upgrade1`–`upgrade6`, `stepH`, `gateway`, `ask`, `desktop`) — 22 files total.
- Fixture audit (`npx vite-node scripts/fixture-audit.ts`) — **31 checks, 31 PASS, 0 FAIL**: 19 fixtures in `tests/fixtures.ts` plus 12 baseline/false-positive guard checks (5 baseline domains, 2 benign domains, 5 `.pk`-family checks).
- `npm run build` — **initial JS 69.07 kB gzip** (`index-SOzCf4gD.js` **23.81 kB gzip** + React `react-cxkclgJA.js` **45.26 kB gzip**; budget ≤ 250 kB, down from 91.19 kB gzip before the final performance pass). Lazy chunks: `analyze` **16.84**, `EvidencePanel` **7.26**, `ShareModal` **5.47**, `ResultCard` **4.20**, `AiExplain` **2.56**, `HistoryView` **1.73**, `copy` **1.60**, `AboutView` **1.13**, `ai` **1.35 kB gzip**; CSS **7.22 kB gzip**; `dist/index.html` **0.78 kB gzip**; generated `dist/sw.js` **2941 bytes** (`mhzaly-shell-598a43cf1867`, 20 precache URLs; `build-sw.mjs` logs 2939 characters).
- PWA check (`node scripts/check-pwa.mjs`) — **8 PASS, 0 FAIL**.
- Live site — https://mhzaly-phish.pages.dev returns **HTTP 200** (latest deployment `ffccb836.mhzaly-phish.pages.dev`, serving `index-SOzCf4gD.js` + `react-cxkclgJA.js` + `style-VHS38k7g.css`, bundle contains `Foran verify karein` sample text and no `Turant verify karein` UI copy); live `/api/ai-status` returns HTTP 200 `{"enabled":true}`; cross-origin `POST /api/explain` with `Origin: https://evil.example` or `Sec-Fetch-Site: cross-site` returns **HTTP 403** `{"status":"error","code":"forbidden_origin","error":"Cross-origin requests are not allowed"}`.
- Live axe (axe-core, WCAG 2.0/2.1 A/AA, headless Chromium/Brave, 2026-12-19 15:31–15:33 EST, result + evidence panel open): initial page **0 violations** at 360/390/768/1280 px; result + evidence **0 violations** at all four widths. Incomplete `color-contrast` checks (30/30/30/42 nodes) were manually reviewed: computed contrast **5.80:1 minimum** (measured rendered pairs 6.08–17.73:1), all pass AA; incomplete only because overlapping/backdrop-blur elements hide the background. Two incomplete `label-content-name-mismatch` checks are the zoom buttons' “−”/“+” glyphs; accessible names “Zoom out”/“Zoom in” describe the controls and the symbols are not speech labels. Every interactive graph node has a transparent hit area **≥44×44 CSS px** (measured minimum 360: 55.3×52.1; 390: 61.7×58.2; 768: 137.8×130; 1280: 119.3×112.6).
- Live regression matrix (headless Chromium/Brave against https://mhzaly-phish.pages.dev, 16/16 expected, 0 mismatches): `google.com`, `cloudflare.com`, `wikipedia.org`, `jazzcash.com.pk`, `nadra.gov.pk`, `jazzy.com`, `mcbride.com`, `Aaj chai pe milte hain` → **SAFE / 0**; `jazzcash.xyz` → **DANGEROUS / 50**; `jazzcash.net` → **SUSPICIOUS / 30**; `jazzcash-pk.com` → **DANGEROUS / 50**; `jazzcash.com.pk.evil-site.example` → **DANGEROUS / 50**; SIM-block/CNIC-verify message → **DANGEROUS / 80**; free-spelled lottery message → **SUSPICIOUS / 25**; free-spelled 1-lakh-link message → **DANGEROUS / 65**; Urdu-script account-block/CNIC-verify message → **SUSPICIOUS / 30**.
- Lighthouse mobile (Lighthouse 13.9.1, temporary headless Chromium/Brave, live URL, **2026-12-19 15:33–15:34 EST**, three runs against final deployed `v1.6.1` build `ffccb836`):
  - `20:33:12Z`: Performance 77, Accessibility 100, Best Practices 100, SEO 91; TBT 997 ms, LCP 917.8 ms, FCP 917.8 ms, CLS 0, SI 3,412 ms, TTI 2,217 ms.
  - `20:33:29Z`: Performance 74, Accessibility 100, Best Practices 100, SEO 91; TBT 1,260.5 ms, LCP 1,038.3 ms, FCP 1,038.3 ms, CLS 0, SI 3,690 ms, TTI 2,594 ms.
  - `20:34:06Z`: Performance 75, Accessibility 100, Best Practices 100, SEO 91; TBT 1,152.5 ms, LCP 1,060.7 ms, FCP 1,060.7 ms, CLS 0, SI 3,705 ms, TTI 2,604 ms.
  - **Median: Performance 75 (range 74–77), Accessibility 100, Best Practices 100, SEO 91; FCP 1,038 ms, LCP 1,038 ms, TBT 1,152.5 ms (range 997–1,260.5 ms), CLS 0, Speed Index 3.7 s, TTI 2.6 s.**
  - **Score history and variance:** Performance **71** (2026-12-18 23:55–23:56 EST, 3-run median, TBT 1,609 ms median, pre-performance-pass baseline) → **88** (2026-12-19 00:03–00:04 EST, 3-run median 85–92, TBT 462 ms) → **89** (2026-12-19 01:14 EST, single Lighthouse 12.8.2 run, Best Practices 96) → **74** (earlier 2026-12-19 `v1.6.1` audit, 3-run median, TBT ~1,208 ms) → **75** (2026-12-19 15:21–15:23 EST, intermediate `v1.6.1` deployment, 3-run median 75/74/87, TBT 1,185.5 ms) → **75** (2026-12-19 15:33–15:34 EST, final build, 3-run median 77/74/75, TBT 1,152.5 ms). Accessibility 100, Best Practices 100 and SEO 91 stayed stable; Performance and TBT vary with run/network/device conditions.

## Honest limitations

- **Heuristic checker, not a guarantee.** A SAFE verdict does not prove a message is harmless and DANGEROUS is not legal proof of fraud; false positives and false negatives are possible. Never share OTP, PIN, CNIC or card numbers; verify via the bank/company’s official app, website or official card number/helpline.
- **Phone numbers found in a message are shown as indicators** (a scammer number is useful evidence). MHZALY never invents or prints authority phone numbers; complaints say to use the official number printed on the bank card or the bank's official website.
- **RDAP is best effort and may be unavailable.** It depends on the IANA bootstrap list, the registry’s RDAP service, network access and a 4 s timeout; `.pk` has no RDAP service in the bootstrap list and returns `unavailable`. Registry errors/timeouts show “check unavailable”; MHZALY never guesses a domain age. `DOM-005` unit/fixture tests use a mocked RDAP response, not a live lookup.
- **Live DNS/RDAP depends on the environment.** Production DNS uses public DoH resolvers (Cloudflare, fallback Google) and at most 3 domains per check with a 4 s timeout; offline or failed lookups are labelled “Check unavailable”. Tests use reserved/mock domains and mocked DNS/RDAP where applicable.
- **AI is optional, best effort and not part of the verdict.** AI explanations and Q&A can fail or be rate-limited (showing `AI abhi available nahi, baaqi check theek hai`); upstream availability/quota and the private `ollama-cloud` Worker deployment determine model uptime; output is sanitized plain text capped at 600 chars and never changes the verdict/score. Per-IP budgets (10 requests / 10 min shared for `/api/explain` + `/api/ask`; 60 / 10 min for `/api/ai-status`), 4 KB body caps and the 500 accepted AI calls/day global cap are best-effort in-memory guardrails per warm isolate, not a durable account-wide spend limit. Cloudflare AI Gateway is not in the request path; for a hard cap, enforce it in the private `ollama-cloud` Worker or route its Workers AI calls through AI Gateway / Workers AI limits.
- **Not built (see feature table):** share target, short link expansion (`URL-003`), URLhaus (`INT-001`), Google Safe Browsing (`INT-002`), QR scan.
- **Lighthouse mobile scores are 3-run medians (2026-12-19 15:33–15:34 EST, Lighthouse 13.9.1, headless Chromium/Brave against the live URL, final deployed `v1.6.1` build): Performance 75 (range 74–77), Accessibility 100, Best Practices 100, SEO 91** (median FCP 1,038 ms, LCP 1,038 ms, TBT 1,152.5 ms range 997–1,260.5 ms, CLS 0, Speed Index 3.7 s, TTI 2.6 s). History: Performance 71 baseline (2026-12-18 23:55–23:56 EST, 3-run median, TBT 1,609 ms) → 88 (2026-12-19 00:03–00:04 EST, 3-run median 85–92, TBT 462 ms) → 89 (2026-12-19 01:14 EST, single Lighthouse 12.8.2 run, Best Practices 96) → 74 (earlier 2026-12-19 `v1.6.1` audit, 3-run median, TBT ~1,208 ms) → 75 (2026-12-19 15:21–15:23 EST, intermediate deployment, 3-run median 74–87, TBT 1,185.5 ms) → 75 (final build, 3-run median 74–77, TBT 1,152.5 ms). Accessibility 100, Best Practices 100 and SEO 91 stayed stable; Performance and TBT vary with run/network/device conditions, so medians from different runs are not directly comparable.
- **No guarantee of future model or registry behavior:** third-party services (Cloudflare, DNS resolvers, IANA bootstrap and registry RDAP endpoints, the separate `ollama-cloud` Worker) can change or be unavailable; the UI is designed to say “check unavailable” rather than guess.

## License

MIT — see [LICENSE](../LICENSE).
