# MHZALY — Final Submission Pack (Banao Express buildathon)

**Links**

- **Live:** https://mhzaly-phish.pages.dev
- **Repo:** https://github.com/Iamhasaanzahid/mhzaly-phish (GitHub visibility: **PUBLIC**, verified with `gh repo view --json visibility,url` on 2026-12-19 00:06 EST)
- **Pages project:** `mhzaly-phish`
- **Built for Banao Express**
- **Screenshot:** `docs/screenshot-1600x1000.png` (1600×1000 live-site capture, refreshed 2026-12-19 00:44 EST against the current production UI after a real check of `Turant verify karein: http://jazzcash-verify-now.example/login` → DANGEROUS 80/100, showing the verdict card/actions)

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

## Build timeline (generated from `git log`, real timestamps, no timestamps altered)

- **Buildathon window start:** Thu 17 Dec 2026 22:00 PKT = `2026-12-17T17:00:00Z`.
- **First commit:** `692a03a` — raw git timestamp `2026-12-18T09:19:04-05:00` = `2026-12-18T14:19:04Z` = **2026-12-18 19:19:04 PKT** (21 h 19 min after the buildathon window start, so the app code was built during the buildathon window); subject: _Tier 1: core phishing checker — rules, live DNS, verdict and evidence UI_.
- **Commits shown:** 66 commits generated from `git log --date=iso-strict` before this document's commit (through `6b95d5e`). The raw `-05:00` timestamps are copied verbatim from git.
- **Latest tag at generation:** `v1.4` — tag creatordate `2026-12-18T23:03:11-05:00`, pointing to commit `12b2d39`. The final release pass is tagged `v1.5` on the final commit after this document's commit.
- **Current HEAD at generation:** `6b95d5e | 2026-12-19T00:06:06-05:00 | docs(final release step 4): log live regression matrix and API checks`.

### Tags

| Tag | Tag creatordate (raw from git) | Commit | Commit subject |
| --- | --- | --- | --- |
| `tier1` | 2026-12-18T09:19:04-05:00 | `692a03a` | Tier 1: core phishing checker — rules, live DNS, verdict and evidence UI |
| `tier2` | 2026-12-18T10:14:21-05:00 | `8904da6` | Tier 2: exact mobile UI, share card, error boundary, RDAP proxy and UI tests |
| `tier3` | 2026-12-18T15:10:07-05:00 | `c3e67b1` | Tier 3: evidence graph, Markdown report, simulated demo, final audit and mhzaly-phish domain |
| `v1` | 2026-12-18T16:54:09-05:00 | `be02215` | docs: README cleanup and verification |
| `v1.1` | 2026-12-18T17:53:27-05:00 | `148ad36` | docs(step-i): final QA, secret scan, deploy and v1.1 log |
| `v1.2` | 2026-12-18T18:03:22-05:00 | `7ac6fb3` | docs(v1.1+): AI gateway, follow-up Q&A, desktop polish and history removal |
| `v1.3` | 2026-12-18T22:38:09-05:00 | `7b75e61` | feat(v1.3): smarter grounded AI — rule guide, per-task model routing with fallback, cautious SAFE wording |
| `v1.4` | 2026-12-18T23:03:11-05:00 | `12b2d39` | auto-sync 2026-12-19T04:02:56Z |

### Full commit log (`git log --date=iso-strict --format='%h | %ad | %D | %s'`)

```
6b95d5e | 2026-12-19T00:06:06-05:00 | HEAD -> main, origin/main | docs(final release step 4): log live regression matrix and API checks
77e8a87 | 2026-12-19T00:04:15-05:00 |  | docs(final release step 3): record measured Lighthouse improvement and bundle sizes
0c651cd | 2026-12-19T00:02:30-05:00 |  | perf(final release step 3): lazy-load non-first-screen code and defer service worker
6da460a | 2026-12-18T23:56:58-05:00 |  | docs(final release step 2): record performance baseline
6c158ad | 2026-12-18T23:54:24-05:00 |  | docs(final release step 1): log public visibility and checks
ef7c544 | 2026-12-18T23:46:25-05:00 |  | docs(final checks step 5): log final verification and public-readiness status
d28a9fe | 2026-12-18T23:45:02-05:00 |  | docs(final checks step 4): add real Lighthouse mobile scores to README and submission
a7a5630 | 2026-12-18T23:43:34-05:00 |  | docs(final checks step 3): note separate ollama-cloud Worker and recorded deployment date
55eaad8 | 2026-12-18T23:43:24-05:00 |  | docs(final checks step 2): log AI Worker unauthenticated exposure check
bab7586 | 2026-12-18T23:42:14-05:00 |  | docs(final checks step 1): scrub local paths and credential filename from docs
a5aa23e | 2026-12-18T23:35:56-05:00 |  | docs(v1.4 final step 4): log final hygiene, secret scan and visibility check
c4729c2 | 2026-12-18T23:35:09-05:00 |  | docs(v1.4 final step 3): add real 1600x1000 live-site screenshot
161eadb | 2026-12-18T23:30:57-05:00 |  | auto-sync 2026-12-19T04:30:56Z
521000e | 2026-12-18T23:25:38-05:00 |  | auto-sync 2026-12-19T04:25:38Z
d343583 | 2026-12-18T23:23:21-05:00 |  | docs(v1.4 final step 2): add submission pack built from real repo facts
bda20e2 | 2026-12-18T23:19:01-05:00 |  | fix(v1.4 final step 1): name real AI processors in privacy copy and docs
12b2d39 | 2026-12-18T23:02:57-05:00 | tag: v1.4 | auto-sync 2026-12-19T04:02:56Z
7c2b65b | 2026-12-18T23:00:16-05:00 |  | fix(v1.4 step 5): Q&A bank-contact wording never SIM, never give a number
8b8fd3c | 2026-12-18T22:58:42-05:00 |  | docs(v1.4 step 4): log abuse limits and daily global cap
7979079 | 2026-12-18T22:57:56-05:00 |  | auto-sync 2026-12-19T03:57:56Z
7d4655d | 2026-12-18T22:54:20-05:00 |  | docs(v1.4 step 3): exact AI privacy wording and pasted-message rejection test
04b0e13 | 2026-12-18T22:51:56-05:00 |  | auto-sync 2026-12-19T03:51:56Z
4892486 | 2026-12-18T22:49:24-05:00 |  | docs(v1.4 step 2): exact feature status table in README
b177d8d | 2026-12-18T22:47:49-05:00 |  | fix(v1.4 step 1): direct registry RDAP via IANA bootstrap with best-effort honesty
01c1fa4 | 2026-12-18T22:45:57-05:00 |  | auto-sync 2026-12-19T03:45:57Z
7b75e61 | 2026-12-18T22:38:09-05:00 | tag: v1.3 | feat(v1.3): smarter grounded AI — rule guide, per-task model routing with fallback, cautious SAFE wording
11fff79 | 2026-12-18T22:34:57-05:00 |  | auto-sync 2026-12-19T03:34:57Z
35576fc | 2026-12-18T22:29:57-05:00 |  | auto-sync 2026-12-19T03:29:57Z
7969726 | 2026-12-18T18:29:49-05:00 |  | auto-sync 2026-12-18T23:29:49Z
7ac6fb3 | 2026-12-18T18:03:22-05:00 | tag: v1.2 | docs(v1.1+): AI gateway, follow-up Q&A, desktop polish and history removal
baa9e36 | 2026-12-18T18:01:49-05:00 |  | auto-sync 2026-12-18T23:01:49Z
16700f0 | 2026-12-18T17:55:50-05:00 |  | auto-sync 2026-12-18T22:55:50Z
148ad36 | 2026-12-18T17:53:27-05:00 | tag: v1.1 | docs(step-i): final QA, secret scan, deploy and v1.1 log
2a2b42b | 2026-12-18T17:52:00-05:00 |  | docs(step-h): document opt-in AI explanation, tests and live verification
adc79cb | 2026-12-18T17:50:49-05:00 |  | auto-sync 2026-12-18T22:50:49Z
35bd599 | 2026-12-18T17:44:49-05:00 |  | auto-sync 2026-12-18T22:44:49Z
6888913 | 2026-12-18T17:38:49-05:00 |  | auto-sync 2026-12-18T22:38:49Z
1038020 | 2026-12-18T17:32:35-05:00 |  | docs(step-b-g): verify existing B/C/E/F and update README for PK-005
3dde754 | 2026-12-18T17:31:39-05:00 |  | feat(step-a): normalize free-spelled Roman Urdu and add PK-005
f4ff679 | 2026-12-18T17:26:49-05:00 |  | auto-sync 2026-12-18T22:26:49Z
be02215 | 2026-12-18T16:54:09-05:00 | tag: v1 | docs: README cleanup and verification
c7cfa8c | 2026-12-18T16:53:48-05:00 |  | docs: update README with verified test and bundle numbers
b391acc | 2026-12-18T16:52:53-05:00 |  | chore: ignore local env files
ad72324 | 2026-12-18T16:52:49-05:00 |  | docs: align README rules and points with code
fb3ee4d | 2026-12-18T16:52:28-05:00 |  | docs: record manual mobile check in README
97ab11f | 2026-12-18T16:52:23-05:00 |  | docs: remove unrelated site references from README
4a00a01 | 2026-12-18T16:50:02-05:00 |  | Final: README update and regression audit for Upgrades 1-5
36f31b0 | 2026-12-18T16:48:18-05:00 |  | Upgrade 5: first-impression polish and live verification
ef2b70f | 2026-12-18T16:47:52-05:00 |  | auto-sync 2026-12-18T21:47:52Z
0707fb8 | 2026-12-18T16:40:04-05:00 |  | Upgrade 4: PWA manifest, icons, service worker and offline honesty
6bb4677 | 2026-12-18T16:35:52-05:00 |  | auto-sync 2026-12-18T21:35:52Z
b3faf22 | 2026-12-18T16:32:27-05:00 |  | Upgrade 3: Report banayein button with defanged complaint text
961c7d0 | 2026-12-18T16:30:52-05:00 |  | auto-sync 2026-12-18T21:30:52Z
4db27fd | 2026-12-18T16:28:52-05:00 |  | Upgrade 2: PK-004 local Pakistani scam patterns
48f6cf9 | 2026-12-18T16:22:37-05:00 |  | Upgrade 1: Urdu-script PK-002 lure and request detection
bf135c3 | 2026-12-18T16:19:52-05:00 |  | auto-sync 2026-12-18T21:19:52Z
bc19153 | 2026-12-18T16:08:25-05:00 |  | auto-sync 2026-12-18T21:08:25Z
25a5679 | 2026-12-18T16:02:52-05:00 |  | auto-sync 2026-12-18T21:02:52Z
976f020 | 2026-12-18T15:57:04-05:00 |  | auto-sync 2026-12-18T20:57:04Z
c3e67b1 | 2026-12-18T15:10:07-05:00 | tag: tier3 | Tier 3: evidence graph, Markdown report, simulated demo, final audit and mhzaly-phish domain
a8d7a6c | 2026-12-18T15:07:52-05:00 |  | auto-sync 2026-12-18T20:07:52Z
e4187a3 | 2026-12-18T15:02:38-05:00 |  | auto-sync 2026-12-18T20:02:38Z
8904da6 | 2026-12-18T10:14:21-05:00 | tag: tier2 | Tier 2: exact mobile UI, share card, error boundary, RDAP proxy and UI tests
6057a30 | 2026-12-18T09:48:57-05:00 |  | feat: exact verdict copy, accuracy rules and fixture/edge test corpus
f3fefd7 | 2026-12-18T09:42:31-05:00 |  | feat: Tier 2 language toggle, local history, share card and About screen
692a03a | 2026-12-18T09:19:04-05:00 | tag: tier1 | Tier 1: core phishing checker — rules, live DNS, verdict and evidence UI
```

## 60-second demo script for judges

| Time | Action | What to point out |
| --- | --- | --- |
| 0:00 | Open https://mhzaly-phish.pages.dev (mobile width 360/390 px works; desktop layout also supported) | Mobile-first checker; no login; plain-text input only. |
| 0:05 | Tap the sample chip **Sample: Fake JazzCash link** (fills `Turant verify karein: http://jazzcash-verify-now.example/login`), then tap **Check karein** | Real deterministic check runs (not a scripted demo): verified live result **DANGEROUS / 80** with `PK-001` brand lookalike, `PK-002` lure/verify request, live DNS on the reserved `.example` host shown honestly, and “Kya karein” advice. |
| 0:18 | Tap **Show evidence** | Evidence panel opens with score waterfall, 4-column evidence graph, rule ledger with exact defanged evidence, DNS result and extracted indicators. |
| 0:28 | Tap **Share** | 1080×1350 verdict card preview opens (defanged indicators, reasons, “Checked with MHZALY”); share via Web Share/file or download PNG. Close it. |
| 0:36 | Clear, paste the Roman Urdu prize-scam sample `Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein: http://prize-claim.example/win`, and tap **Check karein** | Expected **DANGEROUS / 75** with `PK-002`, `PK-005` prize/money claim, live `DNS-001` on `.example` and `COR-001`; reasons and evidence shown in plain Roman Urdu/English. |
| 0:48 | Tap **AI se samjhayein**, read the consent line (names Cloudflare Workers AI — Mistral Small / Meta Llama — via the private Cloudflare Worker; pasted message is not sent), tap **Haan, samjhayein** | Optional AI explanation appears in a purple **`AI-GENERATED`** card; verdict/score/reasons are unchanged. If the AI upstream is unavailable, the exact failure line `AI abhi available nahi, baaqi check theek hai` is shown and the deterministic result stays intact. |
| 0:56 | Optionally type a follow-up such as `Kya main bank ko call karun?` in **Aur poochein** and send | Follow-up `POST /api/ask` sends only structured findings + the typed question; answer is labelled `AI-GENERATED`, tells the user to use the official number printed on their bank card or the bank’s official website, and gives no phone number/SIM advice. |

## Test and build numbers (fresh runs: 2026-12-19, 00:05–01:14 EST)

- `npx tsc --noEmit` — clean, no type errors.
- `npx vitest run` — **241 tests across 22 test files passed** (`classify`, `rules`, `dns`, `analyze`, `fixtures`, `edge`, `rdap`, `tier2`, `tier3`, `ui`, `errorBoundary`, `evidenceGraph`, `upgrade1`–`upgrade6`, `stepH`, `gateway`, `ask`, `desktop`) — 22 files total.
- Fixture audit (`npx vite-node scripts/fixture-audit.ts`) — **31 checks, 31 PASS, 0 FAIL**: 19 fixtures in `tests/fixtures.ts` plus 12 baseline/false-positive guard checks (5 baseline domains, 2 benign domains, 5 `.pk`-family checks).
- `npm run build` — **initial JS 69.07 kB gzip** (`index-BvrD7TSQ.js` **23.81 kB gzip** + React `react-cxkclgJA.js` **45.26 kB gzip**; budget ≤ 250 kB, down from 91.19 kB gzip before the final performance pass). Lazy chunks: `analyze` **16.84**, `EvidencePanel` **7.26**, `ShareModal` **5.47**, `ResultCard` **4.20**, `AiExplain` **2.56**, `HistoryView` **1.73**, `copy` **1.60**, `AboutView` **1.13**, `ai` **1.35 kB gzip**; CSS **7.22 kB gzip**; `dist/index.html` **0.78 kB gzip**; generated `dist/sw.js` **2941 bytes** (`mhzaly-shell-04c00a10baad`, 20 precache URLs; `build-sw.mjs` logs 2939 characters).
- PWA check (`node scripts/check-pwa.mjs`) — **8 PASS, 0 FAIL**.
- Live site — https://mhzaly-phish.pages.dev returns **HTTP 200** (serving `index-BvrD7TSQ.js` + `react-cxkclgJA.js` + `style-Bhjyr5iK.css`); live `/api/ai-status` returns HTTP 200 `{"enabled":true}`; cross-origin `POST /api/explain` with `Origin: https://evil.example` or `Sec-Fetch-Site: cross-site` returns **HTTP 403** `{"status":"error","code":"forbidden_origin","error":"Cross-origin requests are not allowed"}`.
- Live regression matrix (headless Chromium/Brave against https://mhzaly-phish.pages.dev, 16/16 expected, 0 mismatches): `google.com`, `cloudflare.com`, `wikipedia.org`, `jazzcash.com.pk`, `nadra.gov.pk`, `jazzy.com`, `mcbride.com`, `Aaj chai pe milte hain` → **SAFE / 0**; `jazzcash.xyz` → **DANGEROUS / 50**; `jazzcash.net` → **SUSPICIOUS / 30**; `jazzcash-pk.com` → **DANGEROUS / 50**; `jazzcash.com.pk.evil-site.example` → **DANGEROUS / 50**; SIM-block/CNIC-verify message → **DANGEROUS / 80**; free-spelled lottery message → **SUSPICIOUS / 25**; free-spelled 1-lakh-link message → **DANGEROUS / 65**; Urdu-script account-block/CNIC-verify message → **SUSPICIOUS / 30**.
- Lighthouse mobile (Lighthouse 13.9.1, temporary headless Chromium/Brave, live URL, **2026-12-19 00:03–00:04 EST**, three runs):
  - `05:03:10Z`: Performance 85, Accessibility 100, Best Practices 100, SEO 91; TBT 558 ms, LCP 993 ms, FCP 993 ms, CLS 0, SI 3,091 ms, TTI 1,879 ms.
  - `05:03:23Z`: Performance 88, Accessibility 100, Best Practices 100, SEO 91; TBT 462.5 ms, LCP 1,016 ms, FCP 1,016 ms, CLS 0, SI 3,134 ms, TTI 1,672 ms.
  - `05:03:36Z`: Performance 92, Accessibility 100, Best Practices 100, SEO 91; TBT 311 ms, LCP 945 ms, FCP 945 ms, CLS 0, SI 3,133 ms, TTI 1,588 ms.
  - **Median: Performance 88 (range 85–92), Accessibility 100, Best Practices 100, SEO 91; FCP 993 ms, LCP 993 ms, TBT 462 ms (range 311–558 ms), CLS 0, Speed Index 3.1 s, TTI 1.7 s.** Baseline before the final performance pass (same tool, 2026-12-18 23:55–23:56 EST, 3 runs): Performance 71 median (range 71–73), Accessibility 100, Best Practices 100, SEO 91, TBT 1,609 ms median (range 1,371–1,710 ms), LCP 971 ms median.

## Honest limitations

- **Heuristic checker, not a guarantee.** A SAFE verdict does not prove a message is harmless and DANGEROUS is not legal proof of fraud; false positives and false negatives are possible. Never share OTP, PIN, CNIC or card numbers; verify via the bank/company’s official app, website or official card number/helpline.
- **Phone numbers found in a message are shown as indicators** (a scammer number is useful evidence). MHZALY never invents or prints authority phone numbers; complaints say to use the official number printed on the bank card or the bank's official website.
- **RDAP is best effort and may be unavailable.** It depends on the IANA bootstrap list, the registry’s RDAP service, network access and a 4 s timeout; `.pk` has no RDAP service in the bootstrap list and returns `unavailable`. Registry errors/timeouts show “check unavailable”; MHZALY never guesses a domain age. `DOM-005` unit/fixture tests use a mocked RDAP response, not a live lookup.
- **Live DNS/RDAP depends on the environment.** Production DNS uses public DoH resolvers (Cloudflare, fallback Google) and at most 3 domains per check with a 4 s timeout; offline or failed lookups are labelled “Check unavailable”. Tests use reserved/mock domains and mocked DNS/RDAP where applicable.
- **AI is optional, best effort and not part of the verdict.** AI explanations and Q&A can fail or be rate-limited (showing `AI abhi available nahi, baaqi check theek hai`); upstream availability/quota and the private `ollama-cloud` Worker deployment determine model uptime; output is sanitized plain text capped at 600 chars and never changes the verdict/score. Per-IP budgets (10 requests / 10 min shared for `/api/explain` + `/api/ask`; 60 / 10 min for `/api/ai-status`), 4 KB body caps and the 500 accepted AI calls/day global cap are best-effort in-memory guardrails per warm isolate, not a durable account-wide spend limit. Cloudflare AI Gateway is not in the request path; for a hard cap, enforce it in the private `ollama-cloud` Worker or route its Workers AI calls through AI Gateway / Workers AI limits.
- **Not built (see feature table):** share target, short link expansion (`URL-003`), URLhaus (`INT-001`), Google Safe Browsing (`INT-002`), QR scan.
- **Lighthouse mobile scores are 3-run medians (2026-12-19 00:03–00:04 EST, Lighthouse 13.9.1, headless Chromium/Brave against the live URL): Performance 88 (range 85–92), Accessibility 100, Best Practices 100, SEO 91** (median FCP 993 ms, LCP 993 ms, TBT 462 ms range 311–558 ms, CLS 0, Speed Index 3.1 s, TTI 1.7 s). Baseline before the final performance pass was Performance 71 median / TBT 1,609 ms median; scores can vary with network/device conditions and the remaining ~0.5 s TBT is not zero. A later fresh single Lighthouse 12.8.2 mobile run on 2026-12-19 01:14 EST after the final v1.6 fixes scored Performance 89, Accessibility 100, Best Practices 96, SEO 91 (FCP 1.4 s, LCP 1.5 s, TBT 400 ms, CLS 0).
- **No guarantee of future model or registry behavior:** third-party services (Cloudflare, DNS resolvers, IANA bootstrap and registry RDAP endpoints, the separate `ollama-cloud` Worker) can change or be unavailable; the UI is designed to say “check unavailable” rather than guess.

## License

MIT — see [LICENSE](../LICENSE).
