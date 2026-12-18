# MHZALY — Pakistani phishing checker

**Trap hai ya safe?** Paste a suspicious SMS, WhatsApp message, link, domain, IP or log. MHZALY gives a plain-language verdict in about 10 seconds — with 2–3 reasons, exact evidence, and a clear "Kya karein".

Built mobile-first (360 px tested) for Pakistan: fake JazzCash, Easypaisa, bank and NADRA messages are the everyday attack.

- **Live:** https://mhzaly-phish.pages.dev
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
   - RDAP domain age through the same-origin `/api/rdap` Pages Function, 4 s timeout (Tier 3: `DOM-005` under 30 days)
   - If a lookup fails or times out, MHZALY says **check unavailable** and never guesses.
5. `COR-001` correlates findings across categories. The score is clamped to 0–100:
   - **0–24 SAFE** · **25–49 SUSPICIOUS** · **50–100 DANGEROUS**

Every finding carries a rule ID, points, exact evidence, and a provenance tag:

- `LIVE SIGNAL` — came from a live DNS / RDAP lookup
- `RULE MATCH` — deterministic rule, computed locally
- `SIMULATED` — scripted demo only (Tier 3)

## What Tier 2 adds

- **Exact mobile UI spec**: one centred column (max 560 px), 56 px header, 140 px textarea, `used / 8000` counter, clear (x), 52 px primary button, 40 px sample chips, 20 px verdict card with a 6 px coloured left border, 28 px verdict word, JetBrains Mono score, "Kya karein" box, animated evidence panel, exact footer.
- **Language toggle** (Roman Urdu / اردو / English) with RTL support and a persisted choice.
- **Local history** (max 50, deduplicated, clearable) and safe clipboard copy.
- **Share card** (1080 × 1350 PNG): verdict colour band, 96 px verdict word, up to 2 reasons at 44 px, defanged indicators, "Checked with MHZALY" + site URL; Web Share with files when available, otherwise PNG download.
- **Error boundary** with a friendly "Dobara koshish karein" retry, lazy-loaded evidence/share code, and a dev/production `/api/rdap` proxy.
- **Accessibility**: `role="status"` + `aria-live="polite"`, 2 px cyan focus ring, 44 px touch targets, skip link, reduced-motion support.

## Privacy

Your text is analysed in your browser and is never uploaded. Only **domain names** leave the device: to public DNS resolvers (Cloudflare / Google DoH) and to our same-origin RDAP proxy for domain age. Suspicious links are shown as plain text and are never made clickable. There is no HTML injection (`dangerouslySetInnerHTML` is not used anywhere), no analytics and no cookies.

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

Vite + React 18 + TypeScript (strict) + Tailwind CSS + Vitest. Fonts are self-hosted (Space Grotesk, JetBrains Mono, Noto Nastaliq Urdu).

## Commands

```bash
npm install
npm run dev          # local dev server
npx tsc --noEmit     # type check
npx vitest run       # unit tests
npm run build        # production build in dist/
npx wrangler pages deploy dist --project-name mhzaly
```

## Tiers

- **Tier 1** — core checker: paste, verdict, reasons, "Kya karein", evidence panel, sample inputs, privacy note.
- **Tier 2 (done)** — exact mobile UI, share card + Web Share API, language toggle (Roman Urdu / Urdu / English with RTL), local history, copy, About, error boundary.
- **Tier 3** — RDAP domain age, evidence graph, "Show me a trap" simulated demo, Markdown report.

## Verification (Tier 2)

- `npx tsc --noEmit` — clean
- `npx vitest run` — 124 tests across classification, rules, DNS, analysis, fixtures, edge cases, defang/history/i18n/share card, RDAP and UI components
- `npm run build` — initial JS is **36.11 kB gzip** (app) + **45.26 kB gzip** (React) = **81.37 kB gzip**, under the 250 kB budget. Evidence panel (3.29 kB), share modal/card (5.25 kB) and shared defang helper (0.61 kB) are lazy/shared chunks; CSS is 6.45 kB gzip.
- Mobile layout verified at **360 px, 390 px and 768 px** in Chromium: no horizontal scroll, 56 px header, 140 px textarea, 52 px button, 20 px/6 px verdict card, RTL Urdu, evidence animation, share PNG (1080 × 1350), history/About and clean console (no errors or warnings).
- Lighthouse: see the Tier 3 section / final audit for the latest result. If the audit cannot run in this environment, the manual checklist above is the honest fallback.
