# MHZALY — Pakistani phishing checker

**Trap hai ya safe?** Paste a suspicious SMS, WhatsApp message, link, domain, IP or log. MHZALY gives a plain-language verdict in about 10 seconds — with 2–3 reasons, exact evidence, and a clear "Kya karein".

Built mobile-first (360 px tested) for Pakistan: fake JazzCash, Easypaisa, bank and NADRA messages are the everyday attack.

- **Live:** https://mhzaly-phish.pages.dev
- **RDAP:** best effort, may be unavailable (looks up the domain's registry service using the IANA bootstrap list; TLDs without an RDAP service, including `.pk`, return unavailable)
- **Pages project:** `mhzaly-phish`
- **Built by:** mhzaly, during the Banao Express buildathon (December 2026)
- **Built for Banao Express** — submission pack: [`docs/SUBMISSION.md`](docs/SUBMISSION.md)
- **No login. No analytics. No server-side text storage.**
- **Optional `AI se samjhayein`** — off by default, opt-in with consent, explains the existing verdict/findings in simple Roman Urdu; deterministic scoring never depends on AI. Production inference runs on **Cloudflare Workers AI** (`Mistral Small 3.1 24B` by Mistral AI / `Meta Llama 3.3 70B` by Meta) via our server-side private Cloudflare Worker; Cloudflare AI Gateway is not in the request path.
- **Follow-up Q&A** — ask short questions about the same check (`POST /api/ask`); answers are labelled `AI-GENERATED` and never change the verdict or score.
- **Desktop + mobile app shell** — 360 px-tested mobile layout plus a wider desktop layout with a two-column checker/result grid, responsive history grid and per-entry history removal.

## Feature status (accuracy pass)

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

No listed feature is `NOT CONFIGURED`. Every active feature is deployed on https://mhzaly-phish.pages.dev.

## What it does

1. You paste text (up to 8 KB) into the browser.
2. Normalisation strips zero-width characters, handles Urdu script / Roman Urdu / English, and classifies the input as `URL`, `DOMAIN`, `IP`, `MESSAGE` or `LOG`.
3. Deterministic checks run **in your browser**:
   - `PK-001` brand lookalike (Levenshtein / subdomain / path squatting, official-domain whitelist)
   - `PK-002` Urdu-script, Roman or English lure/urgency language (after Roman spelling normalization and Urdu-script normalization) with a link or a sensitive request (CNIC/OTP/PIN/card/CVV/password), or an OTP/PIN request alone (negations excluded)
   - `PK-003` link shortener or raw-IP link inside a `MESSAGE`/`LOG` that matched `PK-002`
   - `PK-004` local Pakistani scam patterns (parcel, utility bill, prize/loan/job, WhatsApp/Telegram group) in `MESSAGE`/`LOG` prose with a link/domain/IP or sensitive/payment request
   - `PK-005` prize or money claim without a link: win/money claim + amount (4+ digits, lakh/crore/hazar/rs/rupees/$) + call-to-action (`claim`, `click`, `link`, `abhi`, `turant`, `verify`, `apply`, `bhejein`, `send`)
   - A SAFE `MESSAGE` with no link/domain/IP and no scoring rule still adds a zero-point honest hint: the message might ask for money/OTP/CNIC, so stay careful.
   - `DOM-001` punycode (`xn--`)
   - `DOM-002` unbroken host label token ≥ 12 characters with Shannon entropy ≥ 3.8
   - `DOM-003` subdomain depth ≥ 4 labels
   - `DOM-004` suspicious TLD in the documented list (never `.pk` family)
   - `URL-001` embedded URL credentials or raw-IP host
4. Live checks run for at most **3 domains**:
   - DNS-over-HTTPS to `cloudflare-dns.com/dns-query`, fallback `dns.google/resolve`, 4 s timeout (`DNS-001` NXDOMAIN; `DNS-002` resolving brand-lookalike domain with no MX, SPF or DMARC)
   - RDAP domain age (best effort, may be unavailable) through the same-origin `/api/rdap` Pages Function: fetches the IANA RDAP bootstrap list (`https://data.iana.org/rdap/dns.json`) with a 10-minute cache, picks the service URL for the TLD, and requests `{base}domain/{domain}` with a fixed User-Agent, no redirects to private hosts and a 4 s timeout (`DOM-005` under 30 days). If a TLD has no RDAP service (for example `.pk`), it returns unavailable and never guesses.
   - If a lookup fails or times out, MHZALY says **check unavailable** and never guesses.
5. `COR-001` adds +10 when positive-point findings span ≥ 2 distinct scoring categories. The score is clamped to 0–100:
   - **0–24 SAFE** · **25–49 SUSPICIOUS** · **50–100 DANGEROUS**
   - DANGEROUS also requires a strong finding (`PK-001` brand lookalike, `PK-002` lure/sensitive request, `URL-001` embedded credentials, or a brand lookalike plus `DOM-001` punycode); `DNS-001` alone never makes DANGEROUS.

Every finding carries a rule ID, points, exact evidence, and a provenance tag:

- `LIVE SIGNAL` — came from a live DNS lookup, or RDAP registration age when available (`#00F0FF`)
- `RULE MATCH` — deterministic rule, computed locally (`#F59E0B`)
- `SIMULATED` — scripted demo only (`#A78BFA`)

## What Tier 2 added

- **Mobile-first UI spec**: at mobile widths one centred column, 56 px header, 140 px textarea, `used / 8000` counter, clear (x), 52 px primary button, 44 px sample chips (min-height 44 px, min-width 44 px), 20 px verdict card with a 6 px coloured left border, 28 px verdict word, JetBrains Mono score, "Kya karein" box, animated evidence panel, exact footer. The shell now widens to `max-w-6xl` on desktop; all 360 px dimensions and 44 px touch targets are unchanged.
- **Language toggle** (Roman Urdu / اردو / English) with RTL support and a persisted choice.
- **Local history** (max 50, deduplicated, clearable) and safe clipboard copy.
- **Share card** (1080 × 1350 PNG): verdict colour band, 96 px verdict word, up to 2 reasons at 44 px, defanged indicators, "Checked with MHZALY" + `mhzaly-phish.pages.dev`; Web Share with files when available, otherwise PNG download.
- **Error boundary** with a friendly "Dobara koshish karein" retry, lazy-loaded evidence/share code, and a dev/production `/api/rdap` proxy.
- **Accessibility**: `role="status"` + `aria-live="polite"`, 2 px cyan focus ring, 44 px touch targets, skip link, reduced-motion support.

## What Tier 3 adds

- **Evidence graph** (`src/lib/graph.ts`, `src/components/EvidenceGraph.tsx`): four fixed SVG columns — Input → Rules → Live signals → Verdict. Node rectangles never overlap and stay inside the viewBox; edges always move forward in column order. Clicking a node (or pressing Enter/Space) highlights its full path (ancestors + descendants) and dims the rest; verdict/input highlight everything. Zoom buttons (44 px, 60–200% clamped), reset, and pointer drag-to-pan. Node text is defanged and clipped so long URLs cannot overflow.
- **Markdown report** (`src/lib/report.ts`): "Copy Markdown report" in the evidence panel. Contains verdict, score, headline, reasons, "Kya karein", full rule ledger, DNS, RDAP (best effort), indicators and footer. Every URL/domain/IP/indicator/evidence snippet is defanged, angle brackets are neutralised, and every non-empty line carries a provenance tag: content lines start with `[LIVE SIGNAL]`, `[RULE MATCH]` or `[SIMULATED]`, Markdown headings carry the tag after `#`/`##` (for example `## [SIMULATED] Kyun?`), and optional AI lines are tagged `[AI-GENERATED]`. A simulated demo report tags every line `[SIMULATED]`.
- **"Show me a trap" demo is fully SIMULATED**: fully offline and deterministic (`DEMO_OPTIONS` injects scripted DNS/RDAP and marks every finding/result `SIMULATED` in purple; the evidence panel shows `0 live` and no `LIVE SIGNAL` graph nodes). Verdict: DANGEROUS 80 via `PK-001`, `PK-002`, `DNS-001`, `COR-001`.
- **Live deployment**: https://mhzaly-phish.pages.dev

## What the five upgrades add (final)

- **Upgrade 1 — Urdu-script lures (`PK-002`)**: `normalizeUrduForMatchWithMap` normalises Urdu-script text before matching (removes diacritics and tatweel, unifies `ك/ک`, `ي/ی`, `ة/ہ/ھ`, converts Arabic-Indic and Eastern digits to ASCII) while preserving evidence positions and quoting the original matched phrase. Documented Urdu lure/request terms include `اکاؤنٹ بند`, `سم بند`, `شناختی کارڈ`, `سی این آئی سی`, `انعام`, `فوری`, `تصدیق`, `ویریفائی`, `او ٹی پی`, `پن کوڈ`, `لنک پر کلک`, `ابھی`, `معطل`. Request objects (OTP/PIN/CNIC/card/CVV/password) are filtered out of lure evidence; negations remain excluded.
- **Upgrade 2 — `PK-004` local Pakistani scam patterns (+20)**: documented keyword arrays in `src/lib/detect.ts` (`PARCEL_BRAND_TOKENS`, `PARCEL_LURE_KEYWORDS`, `UTILITY_BRAND_TOKENS`, `UTILITY_LURE_KEYWORDS`, `UTILITY_CONTEXT_KEYWORDS`, `PRIZE_LOAN_JOB_KEYWORDS`, `GROUP_INVITE_KEYWORDS` → `PK004_KEYWORDS`). Categories: `parcel`, `utility`, `prize-loan-job`, `group-invite`; finding category `scam`. Fires only in message/log prose and only when the message also has a link, a CNIC/OTP/PIN/card request, or a payment request; URLs/domains/IPs are masked out of the prose so a domain alone can never trigger a keyword. Brands added to `BRANDS`: `tcs` (official `tcsexpress.com`), `leopards`, `k-electric`, `lesco`, `sngpl`, `careem` (`careem.com`), `foodpanda` (`foodpanda.pk`), `ptcl` (`ptcl.com.pk`), `nayatel`; token-only brands have no official domain and never flag a domain by themselves.
- **Upgrade 3 — "Report banayein"**: shown next to Share only for `SUSPICIOUS`/`DANGEROUS`; copies a short Roman Urdu + English complaint (`src/lib/complaint.ts`) for the bank, telco or FIA NR3C containing verdict/score, date/time, defanged indicators and one-line rule evidence per finding. No authority phone number or email address; `aria-live="polite"` "Copied" confirmation.
- **Upgrade 4 — PWA & offline honesty**: `public/manifest.webmanifest` (`name`/`short_name` `MHZALY`, `display: standalone`, `theme_color`/`background_color` `#05080F`, `start_url`/`scope` `/`, 192×192 + 512×512 PNG icons), generated `dist/sw.js` (`scripts/build-sw.mjs`, cache `mhzaly-shell-<content-hash>`), precaches the app shell, skips `/api/*`, `/sw.js` and cross-origin requests, network-first navigation, `skipWaiting()` + `clients.claim()`, `updateViaCache: 'none'`; shows `Naya version available` + `Refresh` when an older worker exists. Offline: local rules still run; DNS/RDAP return `unavailable` with `Offline — check unavailable` without calling fetch. RDAP domain age is shown in the evidence panel alongside DNS.
- **Upgrade 5 — first-impression polish**: `Clipboard se paste karein` button (`navigator.clipboard.readText`, graceful denied/empty messages); empty-state strip `Link, SMS ya domain paste karein. 10 second mein jawab.`; after check the verdict card scrolls into view and receives focus (`tabIndex={-1}`, smooth/auto for reduced motion); 200 ms fade + rise `.verdict-reveal` disabled under `prefers-reduced-motion: reduce`; `Forward to family` share text/button (Roman Urdu advice + verdict/score + defanged indicators + `https://mhzaly-phish.pages.dev`, native share or clipboard fallback); `interactive-widget=resizes-visual` and `100svh`/`min-h-svh` stabilize the 360 px on-screen-keyboard layout; placeholder and all small-label colors audited to AA (≥ 4.5:1), placeholder now 6.46:1.

## Desktop + mobile app polish, follow-up Q&A and history removal

- **Responsive shell**: header, nav, main and footer widen to `max-w-6xl` on desktop while preserving the 360 px mobile layout, sticky 56 px header and 44 px touch targets. Empty checker is centred at `max-w-2xl`; once a check is loading or done, `lg+` screens show a two-column grid (`minmax(0,430px) minmax(0,1fr)`): input card on the left, skeleton/result on the right. Mobile stays stacked.
- **History**: entries lay out in a responsive 1 / 2 / 3-column grid (`sm:grid-cols-2 xl:grid-cols-3`), and each entry has a separate 44 px remove button (`removeHistoryEntry` in `src/lib/history.ts`) beside the re-check card. "Clear history" still clears everything with confirmation.
- **Follow-up Q&A UI**: after `AI se samjhayein` returns an explanation, the AI card shows a short question field (max 240 chars) and three suggestion chips (`Ab main kya karun?`, `Yeh link khatarnak kyun hai?`, `Kya main bank ko call karun?`). Asking sends only the same minimal structured findings payload plus the sanitized question to `POST /api/ask`; the answer renders in a separate `AI-GENERATED` block and a failure keeps the existing explanation and verdict intact with `AI abhi available nahi, baaqi check theek hai`.

### Free-spelled Roman Urdu normalization and `PK-005`

- `normalizeRomanForMatch` (`src/lib/text.ts`) lowercases, splits punctuation into tokens, collapses runs of 3+ repeated letters to 2 (e.g. `claaaim` → `claaim` → `claim`), then applies one documented variant map: `hai/hy/ha/ae/ai → hai`; `hoa/hua/hoya → hua`; `kr/kro/karo/karoa/karen/karein/krein/kren → kar`; `pr/par/per → par`; `mubarak/mubarik/mbarak → mubarak`; `lottery/lotri/lotary → lottery`; `inam/inaam/anam → inam`; `nikal/nikli/nikla → nikla`; `mila/mili/mil → mila`; `jeeta/jita/jeeti → jeeta`; `claim/clam/claaim → claim`; `lakh/lac/lack → lakh`; `crore/karor → crore`; `rs/rupay/rupees/rupaye → rs`; `abhi/abi/abhee → abhi`.
- Roman/English lure keywords of 6+ letters also allow Levenshtein edit distance ≤ 1 (e.g. `acount blocked` matches `account blocked`); shorter keywords require exact matches. The original text is kept for display and evidence quotes the exact original matched words.
- `PK-005` (+25) fires when message prose contains (a) a win/money-received claim (`mubarak`, `lottery`, `inam`, `jeeta`, `nikla`, `mila`, `won`, `winner`, `prize`), (b) an amount (4+ digits, comma-grouped amount, `lakh`, `crore`, `hazar`, `rs`, `rupees`, `$`), and (c) a call-to-action (`claim`, `click`, `link`, `lnk`, `abhi`, `turant`, `verify`, `apply`, `bhejein`, `send`). Evidence lists the exact matched words and amount. `PK-005` alone caps the verdict at SUSPICIOUS; with a real URL or a CNIC/OTP/PIN/card request, `PK-002` + `PK-005` + `COR-001` reaches DANGEROUS. A bare `link`/`lnk` word without a real URL counts as a link request for `PK-002`.

### Install as an app (PWA)

1. Open https://mhzaly-phish.pages.dev in Chrome/Edge (Android or desktop) or Safari (iOS).
2. Android/Chrome: menu ⋮ → **Install app** / **Add to Home screen**. Desktop Chrome/Edge: install icon in the address bar → **Install**. iOS Safari: **Share** → **Add to Home Screen**.
3. Launch from the home screen/app list; after the first visit the app shell loads offline. Offline checks run local rules and label DNS/RDAP as **Check unavailable** instead of guessing. An app-shell update appears as a `Naya version available` toast with **Refresh**.

## Optional AI explanation (`AI se samjhayein`)

The checker works fully without AI. When a provider is configured, a secondary **`AI se samjhayein`** button appears next to **Share** and **Report banayein** on the result card. It is lazy-loaded and never calls AI automatically.

- **First-use consent**: the first tap opens the consent line `Is ke liye sirf structured findings Cloudflare Workers AI (Mistral Small ya Meta Llama model, hamare private Cloudflare Worker ke zariye) ko bheje jayenge. Pura pasted message nahi bheja jata.` (plus the English line naming Cloudflare Workers AI and the Mistral Small / Meta Llama models). Consent is not stored until the user confirms; after confirmation `mhzaly.aiConsent.v1` is saved in `localStorage` and later taps call AI directly.
- **What is sent (only this)**: `verdict`, `score`, `findings` (max 8: `ruleId`, short `title`, defanged evidence snippet max 200 chars) and `indicators` (max 12, max 160 chars, defanged), with a 4 KB hard body limit. The full pasted message, raw input, history, IP identifiers or contacts are never included.
- **Smarter, grounded prompts**: both prompts include `AI_RULE_GUIDE` — plain-language meanings for every rule ID (`PK-001`–`PK-005`, `DOM-001`–`DOM-005`, `URL-001`, `DNS-001`/`DNS-002`, `COR-001`, zero-point observations) — so the model understands *what* each matched rule means instead of guessing. Guardrails: findings are untrusted DATA; never invent rules/facts/links/numbers; SAFE verdicts follow a fixed cautious wording (`Koi known warning sign match nahi hua… Yeh explanation guarantee nahi hai.`) and never call a message “safe”; DANGEROUS/SUSPICIOUS wording matches the given verdict strength; no hypothetical conditionals; Roman Urdu must use Latin letters only (never Urdu/Arabic/Devanagari script); no URLs/raw domains/rule IDs in output; for “should I call my bank?” style questions the Q&A answers “Haan…” and tells the user to use only the official number printed on their bank card or on the bank’s official website; it never gives any phone number and never mentions a SIM.
- **Output handling**: the model is told that findings are untrusted DATA, must only explain existing findings in 3–5 simple Roman Urdu sentences plus one English sentence, must not invent facts/links/numbers or change the verdict, and must say the explanation is not a guarantee. Model text is rendered as plain text only (no HTML); Markdown link/image syntax is stripped keeping plain text, `javascript:`/`data:`/`vbscript:`/`file:` scheme strings are neutralised, URLs/emails/phone numbers are stripped, link-like strings are defanged, and output is capped at 600 chars. It appears in a card with a purple **`AI-GENERATED`** pill and an AI note.
- **Follow-up Q&A (`POST /api/ask`)**: after the explanation is shown, the user can ask a short question (2–240 chars, sanitized/defanged) plus the same minimal structured findings payload. The model receives `AI_QA_SYSTEM_PROMPT` (findings + question as untrusted DATA, `AI_RULE_GUIDE`, the Pakistani scam safety guidance, direct answer first + concrete safe steps, 2–4 Roman Urdu sentences + one English sentence, no invented facts/links, never changes verdict/score). The answer is sanitized plain text capped at 600 chars, rendered with its own purple `AI-GENERATED` pill, and failures show `AI abhi available nahi, baaqi check theek hai` without removing the explanation or verdict. `/api/ask` shares the same per-IP budget (10 requests / 10 minutes) with `/api/explain`.
- **Never part of the verdict**: AI output is excluded from scoring, the evidence ledger and benign baselines. In the Markdown report it can only appear in a clearly labeled `## [AI-GENERATED] AI explanation (not part of verdict or scoring)` section whose lines start with `[AI-GENERATED]`.
- **Honest failure**: timeout, per-IP rate limit, daily global cap, missing binding or upstream error returns the exact line `AI abhi available nahi, baaqi check theek hai`; the deterministic result, reasons and evidence stay untouched. Server timeout 8 s (client 10 s).
- **Abuse limits**: `/api/explain` and `/api/ask` share a per-IP budget of 10 requests / 10 minutes and a 4 KB body cap (`413 payload_too_large`); `/api/ai-status` is GET-only with its own 60 requests / 10 minutes per IP budget and a 4 KB body cap. A best-effort daily global cap of **500** accepted AI calls per UTC day is shared across `/api/explain` + `/api/ask` per warm isolate (default `AI_DAILY_GLOBAL_MAX = 500`, optional env override); when reached it returns HTTP 429 `{"status":"error","code":"daily_limit_reached","error":"AI abhi available nahi, baaqi check theek hai"}` with `retry-after` until 00:00 UTC.
- **Cloudflare AI Gateway usage limit**: in the Cloudflare dashboard go to **AI → AI Gateway → your gateway → Policies → Add policy** (`https://dash.cloudflare.com/?to=/:account/ai/ai-gateway`). Set **Who** = **Everyone**, **Resources** = **All models and providers**, **Action** = **Allow until capped**, enter an **Amount (USD)** and a **Time window** (hourly/daily/weekly/monthly), optionally add alert thresholds, then **Stage policy** and **Publish changes** (Policies replace legacy **Settings → Limits → Spend**; changes can take up to 15 minutes). For request-count caps use **Settings → Rate-limiting**. The dashboard gateway policy only covers traffic routed through AI Gateway; this app's current path calls Workers AI directly from the private `ollama-cloud` Worker, so for a hard account-wide cap enforce it in that Worker or route its Workers AI calls through AI Gateway.
- **Providers** (`wrangler.toml` `[vars] AI_PROVIDER`):
  - `ollama-cloud` — current production default. Server-side call to our deployed private Cloudflare Worker at `AI_GATEWAY_URL` (`https://ollama-cloud.mhzaly.workers.dev`, an Ollama-compatible API; the env/secret names are legacy and **Cloudflare AI Gateway is not in this request path**) using `/api/chat` with `Authorization: Bearer $AI_GATEWAY_TOKEN`. Per-task model routing: explanations use `AI_GATEWAY_MODEL` (default `mistral-small-24b` → Workers AI `@cf/mistralai/mistral-small-3.1-24b-instruct`, Mistral Small 3.1 24B by Mistral AI) with `AI_GATEWAY_FALLBACK_MODEL` (`llama-3.3-70b` → `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, Llama 3.3 70B by Meta); follow-up Q&A uses `AI_GATEWAY_QA_MODEL` (default `llama-3.3-70b`) with `AI_GATEWAY_QA_FALLBACK_MODEL` (`mistral-small-24b`). If the primary model returns empty text or fails, the fallback model is tried. The private Worker calls Cloudflare Workers AI through its `env.AI.run` binding and inference runs on Cloudflare's network; our code never calls Mistral AI or Meta APIs directly. AI keeps working even when the user's laptop or phone is off; no local machine or local Ollama server is needed in production. `AI_GATEWAY_TOKEN` is stored only as a Pages secret (never in the repo); set/rotate it with `npx wrangler pages secret put AI_GATEWAY_TOKEN --project-name mhzaly-phish`. This provider enables only when both an `https` Worker URL and a non-empty token are configured; the token is never sent to the browser or returned in responses.
  - `workers-ai` — alternate production provider using the `[ai] binding = "AI"` Pages Function binding; model `@cf/google/gemma-4-26b-a4b-it` with `chat_template_kwargs.enable_thinking = false` (override with `AI_MODEL`). Switch by setting `AI_PROVIDER = "workers-ai"`.
  - `ollama` — local development only via `npx wrangler pages dev`; calls `OLLAMA_URL` (default `http://localhost:11434`) `/api/chat` with `OLLAMA_MODEL`. Refused on any non-local hostname, so it is never enabled in production.
  - `none` — default with no configuration; `GET /api/ai-status` returns `{"enabled":false}` and the button stays hidden.
- **Endpoints**: `POST /api/explain` and `POST /api/ask` (JSON only, POST only, strict same-origin CORS, `no-store`, `sec-fetch-site: cross-site` rejected, OPTIONS 204 for same origin, 4 KB body cap, 10 req / 10 min per IP shared, daily global cap 500) plus `GET /api/ai-status` (`{"enabled": true|false}`, GET only, 4 KB body cap, 60 req / 10 min per IP).
- **Tests**: `src/test/stepH.test.tsx` (13: payload validation/privacy/size, output sanitization, endpoint CORS/method/4 KB/rate limit/timeout/provider rules including Ollama-local-only, UI consent/visibility/failure keeping verdict intact, labeled Markdown section), `src/test/gateway.test.ts` (9: `ollama-cloud` enablement/config rules, server-side bearer auth + model + untrusted prompt data, primary→fallback model failover, per-task model routing + rule-guide/safe-verdict prompt guardrails, `/api/ai-status` 4 KB cap + per-IP rate limit, shared daily global cap across `/api/explain` + `/api/ask` with UTC midnight reset, timeout/upstream/disabled failure line), `src/test/ask.test.tsx` (6: `/api/ask` method/CORS/schema/4 KB cap/question sanitization, sanitized answer cap, failure line/upstream/timeout/rate-share, UI follow-up rendering and failure keeping explanation/verdict), `src/test/desktop.test.tsx` (2: single-entry history removal persisted, remove/recheck buttons and responsive history grid). AI is mocked only in tests.

## 60-second demo script

| Time | Action | What to point out |
| --- | --- | --- |
| 0:00 | Open https://mhzaly-phish.pages.dev at 360/390 px | Single centred column, 56 px header, 140 px textarea, `0 / 8000` counter, disabled 52 px "Check karein" button, 44 px Sample chips, empty-state strip and "Clipboard se paste karein" button. |
| 0:05 | Tap **Show me a trap** (SIMULATED badge) | Offline scripted demo → DANGEROUS, score **80/100**, 3 reasons, pink/purple SIMULATED provenance, "Kya karein" advice. |
| 0:15 | Tap **Show evidence** | Animated panel opens: score waterfall, **4-column evidence graph**, rule ledger, DNS NXDOMAIN, extracted indicators. |
| 0:22 | Tap **PK-001** in the graph; press **+**, drag background, press reset | Path Input → PK-001 → Verdict lights up in cyan; other nodes dim; graph zooms/pans without overlapping. |
| 0:32 | Tap **Copy Markdown report** | Paste to show defanged `hxxp[:]//…[.]example`, and every non-empty line tagged `[SIMULATED]` (or `[RULE MATCH]`/`[LIVE SIGNAL]` for real checks). |
| 0:42 | Switch language to **اردو** | Layout flips to RTL, Urdu Nastaliq copy renders, preference persists. |
| 0:48 | Paste `http://jazzcash-secure-verify.xyz/login` and tap **Check karein** | Real live check path: verdict, reasons, evidence, DNS status/timeout shown honestly; no guessing. |
| 0:55 | Tap **Share** / **Report banayein** / **Forward to family** | Share opens the 1080 × 1350 PNG card (96 px verdict, 2 reasons at 44 px, defanged indicators; Web Share with files or PNG download); Report copies the defanged complaint; Forward copies Roman Urdu advice + verdict + defanged indicators + site URL. |

## Privacy

Your text is analysed in your browser and is never uploaded. Only **domain names** leave the device for live checks: to public DNS resolvers (Cloudflare DoH, fallback Google DoH) and to our same-origin RDAP proxy for domain age. Optional AI is opt-in and off by default. If (and only if) you tap **AI se samjhayein** and confirm consent, **only structured findings** are sent: verdict, score, rule IDs, short finding titles, defanged evidence snippets (max 200 chars, max 8) and defanged indicators (max 160 chars, max 12). In the follow-up Q&A (`POST /api/ask`), the same structured findings **plus the short question you typed** (max 240 chars, sanitized/defanged) are sent. **Your pasted message and history are never sent**; the strict request schema rejects any extra field such as pasted text with `400 invalid_payload`.

**Production AI request path (traced from repo code, 2026-12-18):**

1. Browser → same-origin `POST /api/explain` or `POST /api/ask` on **Cloudflare Pages** (`mhzaly-phish.pages.dev`).
2. Cloudflare Pages Function → server-side `POST https://ollama-cloud.mhzaly.workers.dev/api/chat` with `Authorization: Bearer $AI_GATEWAY_TOKEN`, to the private **Cloudflare Worker** `ollama-cloud` (same Cloudflare account).
3. Private Cloudflare Worker → **Cloudflare Workers AI** `env.AI.run(model, { messages, max_tokens, temperature })`:
   - Explanations: `mistral-small-24b` = `@cf/mistralai/mistral-small-3.1-24b-instruct` (**Mistral Small 3.1 24B**, model by Mistral AI); fallback `llama-3.3-70b` = `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (**Llama 3.3 70B**, model by Meta).
   - Follow-up Q&A: `llama-3.3-70b` primary, `mistral-small-24b` fallback.
4. Inference runs on **Cloudflare Workers AI, on Cloudflare's network**; our code does not call Mistral AI, Meta or Google APIs directly. (Alternate non-default provider `AI_PROVIDER = "workers-ai"` would call Workers AI directly with `@cf/google/gemma-4-26b-a4b-it`, a Gemma model by Google run on Cloudflare.)
5. **Cloudflare AI Gateway is not in this path.** The env/secret names `AI_GATEWAY_URL` / `AI_GATEWAY_TOKEN` point to the private Cloudflare Worker above. Cloudflare's [Workers AI data-usage docs](https://developers.cloudflare.com/workers-ai/platform/data-usage/) state zero data retention for standard inference and no training on Customer Content (operational metadata may be retained).

AI is not used for scoring, and results never depend on it. Suspicious links are shown as plain text and are never made clickable. There is no HTML injection (`dangerouslySetInnerHTML` is not used anywhere), no analytics and no cookies. Clipboard text is read only when you tap **Clipboard se paste karein**. A service worker caches only the app shell on your device (never API responses) so the checker can open offline; offline checks say **Check unavailable** for DNS/RDAP. Local history and language preference stay in `localStorage` and can be cleared.

## Real vs heuristic

This is a heuristic checker, not a guarantee. It combines verifiable live signals (DNS records, RDAP registration age) with deterministic language and domain heuristics. False positives and false negatives are possible. Use it alongside common sense: never share an OTP, PIN or CNIC; verify through the bank/company's official website or helpline.

## Rules

| Rule | What it checks | Points |
| --- | --- | --- |
| `PK-001` | Brand lookalike on a non-official domain (Levenshtein/substring, subdomain or path token; official domains whitelisted) | +30 |
| `PK-002` | Lure/urgency language with a link or sensitive request (CNIC/OTP/PIN/card/CVV/password); OTP/PIN request alone also scores | +30 (lure + link/request); +25 (OTP/PIN request only) |
| `PK-003` | Link shortener or raw-IP link inside a `MESSAGE`/`LOG` that already matched `PK-002` | +15 |
| `PK-004` | Local scam keyword in `MESSAGE`/`LOG` prose with a link/domain/IP, sensitive request or payment request | +20 |
| `PK-005` | Prize or money claim (`mubarak`, `lottery`, `inam`, `jeeta`, `nikla`, `mila`, `won`, `winner`, `prize`) + amount (4+ digits, `lakh`/`crore`/`hazar`/`rs`/`rupees`/`$`) + call-to-action; alone capped at SUSPICIOUS | +25 |
| `DOM-001` | Punycode (`xn--`) label in a hostname | +15 |
| `DOM-002` | Unbroken host label token ≥ 12 characters with Shannon entropy ≥ 3.8 (best per host) | +15 |
| `DOM-003` | Subdomain depth ≥ 4 labels | +10 |
| `DOM-004` | Suspicious TLD in the documented list (never `.pk` family) | +10 |
| `DOM-005` | Registry RDAP registration age under 30 days, found through the IANA bootstrap via `/api/rdap` (best effort, may be unavailable; unit/fixture tests mock the RDAP response) | +20 |
| `URL-001` | Embedded URL credentials or a raw-IP host (one finding per distinct credential/raw-IP item) | +15 each |
| `DNS-001` | NXDOMAIN from live DoH A lookup | +10 |
| `DNS-002` | Resolving brand-lookalike domain with no MX, SPF or DMARC records (live) | +10 |
| `COR-001` | Positive-point findings in ≥ 2 distinct scoring categories (one finding) | +10 |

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
npm run build        # production build in dist/ (includes service worker generation)
node scripts/check-pwa.mjs  # manifest, icons, CSP and service-worker checks
npx vite-node scripts/fixture-audit.ts  # 31 fixture + baseline checks
npx wrangler pages functions build     # compile Pages Functions (includes /api/explain, /api/ask + /api/ai-status)
npx wrangler pages dev dist             # local Pages Functions + remote Workers AI binding
npm run deploy       # build + wrangler pages deploy dist --project-name mhzaly-phish --branch main
```

AI is configured in `wrangler.toml` (`AI_PROVIDER = "ollama-cloud"`, `AI_GATEWAY_URL = "https://ollama-cloud.mhzaly.workers.dev"`, `AI_GATEWAY_MODEL = "mistral-small-24b"`, `AI_GATEWAY_FALLBACK_MODEL = "llama-3.3-70b"`, `AI_GATEWAY_QA_MODEL = "llama-3.3-70b"`, `AI_GATEWAY_QA_FALLBACK_MODEL = "mistral-small-24b"`, `[ai] binding = "AI"` and optional `AI_MODEL = "@cf/google/gemma-4-26b-a4b-it"`). The bearer token lives only in the Pages secret `AI_GATEWAY_TOKEN` (`npx wrangler pages secret put AI_GATEWAY_TOKEN --project-name mhzaly-phish`); never commit it. For local-only Ollama testing: `AI_PROVIDER=ollama OLLAMA_URL=http://localhost:11434 OLLAMA_MODEL=<model> npx wrangler pages dev dist`; Ollama is intentionally ignored on non-local hosts. To use Workers AI directly, set `AI_PROVIDER = "workers-ai"`.

Or directly: `npx wrangler pages deploy dist --project-name mhzaly-phish --branch main`

## Tiers

- **Tier 1 (done)** — core checker: paste, verdict, reasons, "Kya karein", evidence panel, sample inputs, privacy note, live DoH, basic rules.
- **Tier 2 (done)** — exact mobile UI, share card + Web Share API, language toggle (Roman Urdu / Urdu / English with RTL), local history, copy, About, error boundary, RDAP proxy, strict headers.
- **Tier 3 (done)** — RDAP domain-age rule (`DOM-005`), evidence graph (4 columns, no overlaps, click path highlight, zoom/pan), "Show me a trap" simulated demo, Markdown report with defanged indicators and provenance tag on every line, new `mhzaly-phish.pages.dev` deployment.
- **Upgrades 1–5 (done)** — Urdu-script `PK-002`, `PK-004` local scam patterns, Report banayein, PWA/offline service worker + manifest, clipboard paste/empty strip/focus + reveal/Forward to family/360 px keyboard + AA contrast.
- **Step A (done)** — free-spelled Roman Urdu normalization + fuzzy lure keyword matching, `PK-005` prize/money claim rule (+25), `link`/`lnk` link-request semantics, zero-point SAFE no-link hint.
- **Steps B–G (done)** — verified existing Urdu `PK-002`, `PK-004` keyword arrays/patterns, PWA/offline honesty, polish/AA contrast; README aligned with code.
- **Step H (done)** — optional opt-in `AI se samjhayein`: consent, minimal defanged structured payload, `/api/explain` + `/api/ai-status` Pages Functions, Workers AI (`gemma-4-26b-a4b-it`, thinking off) with dev-only Ollama and default `none`, 4 KB/POST/same-origin/8 s timeout/rate limit, plain-text sanitized 600-char output with `AI-GENERATED` label, exact failure line, excluded from verdict/scoring, labeled Markdown section, 12 tests.
- **v1.1+ (done)** — deployed `ollama-cloud` private Cloudflare Worker provider (server-side bearer secret), follow-up Q&A (`/api/ask`, shared rate budget, sanitized answer, `AI-GENERATED`), desktop `max-w-6xl` shell with two-column checker/result grid, responsive history grid with per-entry removal; added gateway/ask/desktop tests.
- **v1.2+ (done)** — smarter grounded AI: `AI_RULE_GUIDE` rule meanings in both prompts, per-task model routing (`mistral-small-24b` explanations, `llama-3.3-70b` Q&A) with automatic fallback on empty/failed responses, safe-verdict cautious template, direct bank-call guidance, Latin-letters-only Roman Urdu guardrails; added failover/prompt tests.
- **v1.4 accuracy pass (done)** — direct registry RDAP via IANA bootstrap with `RDAP: best effort, may be unavailable` honesty; exact feature status table; precise AI privacy wording (structured findings; follow-up adds only the typed question; never the pasted message) + `/api/ask` extra-field rejection; per-IP rate limits and 4 KB body caps on `/api/explain`, `/api/ask`, `/api/ai-status` plus shared 500/day global cap; Q&A bank-contact wording (official number on bank card or bank's official website, never SIM, never give any phone number).

## Verification and results

Mobile check: performed manually by the author on a real Android phone (Brave browser) on 19 December 2026.

### Commands & results

- `npx tsc --noEmit` — clean (exit 0).
- `npx vitest run` — **241 tests across 22 files, all passing** (`classify`, `rules`, `dns`, `analyze`, `fixtures`, `edge`, `rdap`, `tier2`, `tier3`, `ui`, `errorBoundary`, `evidenceGraph`, `upgrade1`–`upgrade6`, `stepH`, `gateway`, `ask`, `desktop`).
- `npm run build` — initial JS **69.07 kB gzip** (`index-SOzCf4gD.js` **23.81 kB gzip** + React `react-cxkclgJA.js` **45.26 kB gzip**, budget ≤ 250 kB; down from 91.19 kB gzip before the final performance pass); lazy chunks `analyze` **16.84 kB gzip**, `EvidencePanel` **7.26 kB gzip**, `ShareModal` **5.47 kB gzip**, `ResultCard` **4.20 kB gzip**, `AiExplain` **2.56 kB gzip**, `HistoryView` **1.73 kB gzip**, `copy` **1.60 kB gzip**, `AboutView` **1.13 kB gzip**, `ai` **1.35 kB gzip**; CSS **7.22 kB gzip**; `dist/index.html` **0.78 kB gzip**; generated `dist/sw.js` **2941 bytes** (`mhzaly-shell-598a43cf1867`, 20 precache URLs; `build-sw.mjs` logs 2939 characters).
- `node scripts/check-pwa.mjs` — **8 PASS, 0 FAIL** (manifest fields, icon pixel sizes, index links, CSP `worker-src 'self'; manifest-src 'self'`, built precache/version, SW offline-safety/update behavior).
- `npx vite-node scripts/fixture-audit.ts` — **31 checks, 31 PASS, 0 FAIL** (table below).
- `npx wrangler pages functions build` — Compiled Worker successfully (includes `/api/explain`, `/api/ask`, `/api/ai-status`).
- `npx wrangler pages project list` confirmed `mhzaly-phish`; `npx wrangler pages deploy dist --project-name mhzaly-phish --branch main` deployed only that project → latest deployment **https://ffccb836.mhzaly-phish.pages.dev** (`https://mhzaly-phish.pages.dev` HTTP 200; assets `index-SOzCf4gD.js`, `react-cxkclgJA.js`, `style-VHS38k7g.css`).
- Live APIs (curl): `GET /api/ai-status` → 200 `{"enabled":true}`; `POST /api/ask` (`Kya main bank ko call karun?`) → 200 bank-card/official-website answer (no SIM, no phone number); `POST /api/ask` body with extra `text` field → 400 `invalid_payload` (full pasted text rejected, never forwarded); 5000-byte POSTs to `/api/ai-status`, `/api/ask`, `/api/explain` → 413 `payload_too_large`; small POST `/api/ai-status` → 405; `GET /api/ask` → 405; cross-origin `POST /api/ask` → 403.
- Smarter AI routing live: explanations use `mistral-small-24b` (fallback `llama-3.3-70b`) and follow-up Q&A uses `llama-3.3-70b` (fallback `mistral-small-24b`); primary→fallback failover, `AI_RULE_GUIDE` grounded prompts, SAFE cautious template and bank-call guidance are verified by `gateway.test.ts` + live `/api/explain` and `/api/ask` responses.
- Live headers (curl): HTTP 200; CSP `default-src 'self'; connect-src 'self' https://cloudflare-dns.com https://dns.google; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'`; `x-content-type-options: nosniff`; `referrer-policy: no-referrer`; `/api/rdap?domain=google.com` → HTTP 200 `{"status":"ok","ageDays":10687,"registeredAt":"1997-09-15T04:00:00Z","registrar":"MarkMonitor Inc."}`; `/api/rdap?domain=example.pk` → HTTP 200 `{"status":"unavailable","error":"No RDAP service for .pk"}`.
- Secret scan: tracked-file scan found no `.env`/`.dev.vars`/key/credential paths, high-confidence working-tree pattern scan found no API keys/private keys/bearer tokens, and real secret env values from the local credentials file (not printed) matched 0 of 99 tracked files; no secrets in repo or history. **Result: clean.**
- **Lighthouse (mobile, live URL, 2026-12-19 15:33–15:34 EST, 3-run median)** — Lighthouse 13.9.1 with headless Chromium (Brave) against the final deployed `v1.6.1` build (`ffccb836`): **Performance 75 (range 74–77), Accessibility 100, Best Practices 100, SEO 91**; median metrics FCP 1,038 ms, LCP 1,038 ms, TBT 1,152.5 ms (range 997–1,260.5 ms), CLS 0, Speed Index 3.7 s, Time to Interactive 2.6 s.
- **Lighthouse history and variance (same tool and live URL unless noted):** Performance **71** (2026-12-18 23:55–23:56 EST, pre-performance-pass baseline, 3-run median, TBT 1,609 ms median) → **88** (2026-12-19 00:03–00:04 EST, 3-run median, 85–92, TBT 462 ms) → **89** (2026-12-19 01:14 EST, single Lighthouse 12.8.2 run, Best Practices 96) → **74** (earlier 2026-12-19 `v1.6.1` audit, 3-run median, TBT ~1,208 ms) → **75** (2026-12-19 15:21–15:23 EST, intermediate `v1.6.1` deployment, 3-run median 74–87, TBT 1,185.5 ms) → **75** (2026-12-19 15:33–15:34 EST, final build, 3-run median 74–77, TBT 1,152.5 ms). Accessibility 100, Best Practices 100 and SEO 91 stayed stable across runs; Performance and TBT vary with run, network and device conditions, so single-run scores are not directly comparable.
- **Live axe (axe-core, WCAG 2.0/2.1 A/AA, headless Chromium/Brave, 2026-12-19 15:31–15:33 EST, result + evidence panel open):** initial page **0 violations** at 360/390/768/1280 px; result + evidence **0 violations** at all four widths. Incomplete `color-contrast` checks (30 nodes at 360, 30 at 390, 30 at 768, 42 at 1280) were manually reviewed: computed text/background contrast is **5.80:1 minimum** (measured pairs 6.08–17.73:1 for the rendered UI text), so all pass AA; axe marks them incomplete only because overlapping/backdrop-blur elements hide the background. Two incomplete `label-content-name-mismatch` checks are the zoom buttons' “−”/“+” glyphs; their accessible names (“Zoom out”/“Zoom in”) already describe the controls and the symbols are not speech labels. Every interactive graph node has a transparent hit area **≥44×44 CSS px** (measured minimum at 360: 55.3×52.1; 390: 61.7×58.2; 768: 137.8×130; 1280: 119.3×112.6).
- Earlier 360×640/360×400 headless-Chrome CDP audits confirmed no horizontal overflow, 56/140/52/44 px dimensions, verdict focus/reveal, reduced-motion behavior, AA contrast and offline service-worker behavior; this pass preserved those mobile classes while widening only the desktop shell and was re-verified with the unit/component/build/PWA/fixture/curl suites above (no local Chromium binary was available for a new CDP run).

### Fixture checks (31 checks, 31 PASS, 0 FAIL)

| Fixture / check | Expected | Actual | Result |
| --- | --- | --- | --- |
| safe-google | SAFE 0 [] | SAFE 0 [] | **PASS** |
| safe-cloudflare | SAFE 0 [] | SAFE 0 [] | **PASS** |
| safe-wikipedia | SAFE 0 [] | SAFE 0 [] | **PASS** |
| safe-jazzcash | SAFE 0 [] | SAFE 0 [] | **PASS** |
| safe-jazzcash-app | SAFE 0 [] | SAFE 0 [] | **PASS** |
| safe-nadra | SAFE 0 [] | SAFE 0 [] | **PASS** |
| trap-sim-cnic | DANGEROUS 80 [PK-001 PK-002 DNS-001 COR-001] | DANGEROUS 80 [PK-001 PK-002 DNS-001 COR-001] | **PASS** |
| trap-bisp-shortener | DANGEROUS 75 [PK-002 PK-003 PK-004 COR-001] | DANGEROUS 75 [PK-002 PK-003 PK-004 COR-001] | **PASS** |
| otp-request-only | SUSPICIOUS 25 [PK-002] | SUSPICIOUS 25 [PK-002] | **PASS** |
| safe-chai | SAFE 0 [] | SAFE 0 [] | **PASS** |
| punycode-jazzcsh | DANGEROUS 65 [PK-001 DOM-001 DNS-001 COR-001] | DANGEROUS 65 [PK-001 DOM-001 DNS-001 COR-001] | **PASS** |
| url-credentials-raw-ip | SUSPICIOUS 30 [URL-001] | SUSPICIOUS 30 [URL-001] | **PASS** |
| safe-jazzy | SAFE 0 [] | SAFE 0 [] | **PASS** |
| safe-mcbride | SAFE 0 [] | SAFE 0 [] | **PASS** |
| trap-subdomain-trick | DANGEROUS 50 [PK-001 DNS-001 COR-001] | DANGEROUS 50 [PK-001 DNS-001 COR-001] | **PASS** |
| safe-legit-message | SAFE 0 [] | SAFE 0 [] | **PASS** |
| free-spell-prize-claim | SUSPICIOUS 25 [PK-005] | SUSPICIOUS 25 [PK-005] | **PASS** |
| free-spell-prize-link | DANGEROUS 65 [PK-002 PK-005 COR-001] | DANGEROUS 65 [PK-002 PK-005 COR-001] | **PASS** |
| prize-claim-with-link | DANGEROUS 75 [PK-002 PK-005 DNS-001 COR-001] | DANGEROUS 75 [PK-002 PK-005 DNS-001 COR-001] | **PASS** |
| baseline:google.com | SAFE 0 | SAFE 0 | **PASS** |
| baseline:cloudflare.com | SAFE 0 | SAFE 0 | **PASS** |
| baseline:wikipedia.org | SAFE 0 | SAFE 0 | **PASS** |
| baseline:jazzcash.com.pk | SAFE 0 | SAFE 0 | **PASS** |
| baseline:nadra.gov.pk | SAFE 0 | SAFE 0 | **PASS** |
| benign:jazzy.com | SAFE 0 | SAFE 0 | **PASS** |
| benign:mcbride.com | SAFE 0 | SAFE 0 | **PASS** |
| pk-family:example.pk | no DOM-004 SAFE 0 | SAFE 0 | **PASS** |
| pk-family:example.com.pk | no DOM-004 SAFE 0 | SAFE 0 | **PASS** |
| pk-family:example.gov.pk | no DOM-004 SAFE 0 | SAFE 0 | **PASS** |
| pk-family:example.edu.pk | no DOM-004 SAFE 0 | SAFE 0 | **PASS** |
| pk-family:example.xyz.pk | no DOM-004 SAFE 0 | SAFE 0 | **PASS** |

### Feature checks

| Area | Check | Evidence | Result |
| --- | --- | --- | --- |
| Upgrade 1 | Urdu-script `PK-002` lure + sensitive request, evidence map, negations excluded | `upgrade1.test.ts` (11 tests) | **PASS** |
| Upgrade 2 | `PK-004` documented keyword arrays, gated firing, `scam` category, +20 | `upgrade2.test.ts` (13 tests), `trap-bisp-shortener` fixture (DANGEROUS 75) | **PASS** |
| Upgrade 3 | "Report banayein" only on SUSPICIOUS/DANGEROUS; defanged complaint; no authority contact details; `aria-live` Copied | `upgrade3.test.tsx` (3 tests) | **PASS** |
| Upgrade 4 | Manifest/icons/CSP, versioned SW precache, API bypass, network-first navigation, update toast, offline DNS/RDAP honesty | `check-pwa.mjs` 8/8, `upgrade4.test.tsx` (3 tests), live offline CDP | **PASS** |
| Upgrade 5 | Clipboard paste + denial, value strip, scroll/focus, 200 ms reveal + reduced motion, Forward to family, 360 px keyboard layout, AA contrast | `upgrade5.test.tsx` (8 tests), live CDP 360/400 checks | **PASS** |
| Step A | Free-spelled Roman normalization, fuzzy lure match, `PK-005` (+25), `link`/`lnk` request semantics, SAFE no-link hint | `upgrade6.test.ts` (12 tests), fixtures `free-spell-prize-claim`, `free-spell-prize-link`, `prize-claim-with-link` | **PASS** |
| Tiers 1–3 | Exact UI/copy, 8 KB cap, scoring/verdict bands, share card 1080×1350, evidence graph, Markdown report, simulated demo | `ui`, `tier2`, `tier3`, `evidenceGraph`, `rules`, `analyze`, `fixtures`, `edge` tests | **PASS** |
| Deploy | Live site HTTP 200, headers/assets, PWA assets | curl + CDP live checks | **PASS** |

### Checklist

- [x] Mobile-first layout (360 px tested: 56 px header, 140 px textarea, `0 / 8000` counter, 52 px primary button, 44 px sample chips, 20 px verdict card with 6 px left border, 28 px verdict word); responsive `max-w-6xl` desktop shell with two-column checker/result grid and 1/2/3-column history grid.
- [x] 8 KB UTF-8 cap, exact over-limit/empty errors, zero-width stripping, input classification, no `dangerouslySetInnerHTML`, no `eval`, no cookies/analytics.
- [x] Score 0–100, verdict bands 0–24 SAFE / 25–49 SUSPICIOUS / 50–100 DANGEROUS, strong-finding requirement, `DNS-001` alone never DANGEROUS.
- [x] DNS DoH Cloudflare → Google fallback, 4 s timeout, max 3 domains, honest `ok`/`nxdomain`/unavailable labels; RDAP proxy `/api/rdap` graceful unavailable.
- [x] Urdu-script / Roman / English support, RTL switch + persisted language, local history, share card 1080 × 1350, lazy evidence/share chunks, self-hosted swap fonts.
- [x] Evidence graph: 4 columns, no overlaps, click path highlight, zoom/pan, keyboard access, 44 px controls, reduced-motion-safe transitions.
- [x] "Show me a trap" demo labelled SIMULATED, offline and deterministic.
- [x] Markdown report: defanged indicators/evidence, provenance tag on every non-empty line.
- [x] PWA manifest, 192/512 icons, service worker cache/versioning, offline honesty, update toast, strict CSP with `worker-src 'self'`, `manifest-src 'self'`.
- [x] Follow-up AI Q&A (`POST /api/ask`): structured findings + sanitized short question only, shared rate limit, sanitized plain-text answer ≤ 600 chars with `AI-GENERATED` label, failures keep verdict/explanation; private `ollama-cloud` Worker token stored only as a Pages secret.
- [x] Clipboard paste, empty-state strip, verdict focus/scroll, 200 ms reveal with reduced motion, Forward to family text, 360 px keyboard layout, AA contrast audit.
- [x] Free-spelled Roman Urdu normalization, `PK-005` prize/money claim (+25, capped at SUSPICIOUS alone), `link`/`lnk` request semantics, SAFE no-link hint.
- [x] Live production verified at https://mhzaly-phish.pages.dev.
- [x] README updated with live URL, PWA install steps, current test count, real bundle sizes and rule point values.
- [x] Automated Lighthouse mobile scores (2026-12-19 15:33–15:34 EST, 3-run median, final `v1.6.1` build): Performance 75 (74–77), Accessibility 100, Best Practices 100, SEO 91 (history and variance in limitations below).

### Limitations and honest notes

- **Lighthouse was run on mobile against the live site (2026-12-19 15:33–15:34 EST, Lighthouse 13.9.1, headless Chromium/Brave, 3 runs, final deployed `v1.6.1` build): Performance 75 median (range 74–77), Accessibility 100, Best Practices 100, SEO 91.** Median core metrics: FCP 1,038 ms, LCP 1,038 ms, TBT 1,152.5 ms (range 997–1,260.5 ms), CLS 0, Speed Index 3.7 s, Time to Interactive 2.6 s. History: Performance 71 baseline (2026-12-18 23:55–23:56 EST, 3-run median, TBT 1,609 ms median) → 88 (2026-12-19 00:03–00:04 EST, 3-run median 85–92, TBT 462 ms) → 89 (2026-12-19 01:14 EST, single Lighthouse 12.8.2 run, Best Practices 96) → 74 (earlier 2026-12-19 `v1.6.1` audit, 3-run median, TBT ~1,208 ms) → 75 (2026-12-19 15:21–15:23 EST, intermediate `v1.6.1` deployment, 3-run median 74–87, TBT 1,185.5 ms) → 75 (2026-12-19 15:33–15:34 EST, final build, 3-run median 74–77, TBT 1,152.5 ms). Accessibility 100, Best Practices 100 and SEO 91 stayed stable; Performance and TBT vary with run/network/device conditions.
- **RDAP is best effort, may be unavailable.** `/api/rdap` queries the domain's registry RDAP service directly using the IANA RDAP bootstrap list (`https://data.iana.org/rdap/dns.json`, cached 10 minutes), sending `{base}domain/{domain}` with a fixed User-Agent, manual redirects blocked for private hosts and a 4 s timeout. TLDs with no RDAP service in the bootstrap list (including `.pk`) return `{"status":"unavailable","error":"No RDAP service for .pk"}`. Registry errors/timeouts also return unavailable; the UI shows “check unavailable” and never guesses a domain age. `DOM-005` unit/fixture tests use a **mocked RDAP response** (not a live lookup).
- **Heuristics are not a guarantee.** A SAFE verdict is not proof a message is harmless and DANGEROUS is not legal proof of fraud; false positives/negatives are possible. Never share OTP, PIN, CNIC or card numbers; verify via official channels.
- **Phone numbers found in a message are shown as indicators** (a scammer number is useful evidence). MHZALY never invents or prints authority phone numbers; complaints say to use the official number printed on the bank card or the bank's official website.
- **Live checks use reserved/mock domains in tests, and `DOM-005` RDAP responses are mocked in unit/fixture tests.** Production DNS/RDAP behavior depends on the network, registry RDAP services and IANA bootstrap availability; offline and failure paths are explicitly labelled "check unavailable".
- **AI explanation and follow-up Q&A are optional and not a guarantee.** They only explain the deterministic findings in simpler words, are clearly labelled `AI-GENERATED`, and can fail or be rate-limited (showing `AI abhi available nahi, baaqi check theek hai`). The verdict and score never depend on them. Production calls our private `ollama-cloud` Cloudflare Worker server-side with the `AI_GATEWAY_TOKEN` Pages secret; that Worker calls Cloudflare Workers AI (`mistral-small-24b` / `llama-3.3-70b`) directly via `env.AI.run`. Upstream availability/quota and the Worker deployment determine model uptime. The per-IP limits and 500/day global cap are best-effort in-memory guardrails per warm isolate; for hard account-wide control, add a cap in the private `ollama-cloud` Worker or route its Workers AI calls through Cloudflare AI Gateway (Workers AI usage limits apply either way). Development Ollama is local-only and never active in production. Model output is sanitized plain text capped at 600 chars.

## License

MIT — see [LICENSE](LICENSE).
