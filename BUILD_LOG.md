# MHZALY build log

Dated entry after every working step. Times are the system clock on the build machine (America/New_York unless noted).

## 2026-12-18 09:19 EST — Tier 1: core checker
- Built the Vite + React 18 + TypeScript + Tailwind base, deterministic rule modules (PK-001..003, DOM-001..004, URL-001, DNS-001/002, COR-001) and the live DoH client (Cloudflare → Google fallback, 4 s timeout per attempt, max 3 domains).
- Added input preparation (8 KB UTF-8 cap, zero-width stripping, NFKC), indicator extraction, 2–3 traceable reasons, verdict card, "Kya karein", evidence ledger, DNS/indicator panels and sample inputs.
- Tested: `npx tsc --noEmit`, `npx vitest run` (55 tests across classify, rules, DNS and analyze), `npm run build`; deployed to https://mhzaly.pages.dev.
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
