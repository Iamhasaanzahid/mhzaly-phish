import type { Language, LocalizedText } from './types';
import { getBrowserStorage, readStorage, writeStorage } from './storage';

export const LANGUAGE_KEY = 'mhzaly.lang.v1';

export const LANGUAGE_META: Record<
  Language,
  { label: string; short: string; dir: 'ltr' | 'rtl'; htmlLang: string }
> = {
  roman: { label: 'Roman Urdu', short: 'Roman', dir: 'ltr', htmlLang: 'ur-Latn' },
  urdu: { label: 'اردو', short: 'اردو', dir: 'rtl', htmlLang: 'ur' },
  english: { label: 'English', short: 'EN', dir: 'ltr', htmlLang: 'en' },
};

export const LANGUAGE_ORDER: Language[] = ['roman', 'urdu', 'english'];

export function isLanguage(value: unknown): value is Language {
  return value === 'roman' || value === 'urdu' || value === 'english';
}

export function loadLanguage(): Language {
  const raw = readStorage(getBrowserStorage(), LANGUAGE_KEY);
  return isLanguage(raw) ? raw : 'roman';
}

export function saveLanguage(language: Language): void {
  writeStorage(getBrowserStorage(), LANGUAGE_KEY, language);
}

/** Primary text for the selected language. */
export function localized(text: LocalizedText, lang: Language): string {
  if (lang === 'urdu') return text.ur;
  if (lang === 'english') return text.en;
  return text.roman;
}

/** Secondary line shown under the primary text. */
export function secondaryLocalized(
  text: LocalizedText,
  lang: Language,
): { text: string; lang: 'roman' | 'english' } {
  if (lang === 'urdu') return { text: text.en, lang: 'english' };
  if (lang === 'english') return { text: text.roman, lang: 'roman' };
  return { text: text.en, lang: 'english' };
}

export interface RuleRef {
  ruleId: string;
  points: string;
  text: string;
}

export interface UiStrings {
  langToggleLabel: string;
  brandTagline: string;
  navCheck: string;
  navHistory: string;
  navAbout: string;
  heroKicker: string;
  browserFirst: string;
  heroTitleA: string;
  heroTitleB: string;
  pitch: string;
  heroLiveDns: string;
  heroRules: string;
  heroNoAccount: string;
  checkerTitle: string;
  checkerHelp: string;
  valueStrip: string;
  maxBadge: string;
  checkingBadge: string;
  textareaLabel: string;
  placeholder: string;
  bytesLabel: string;
  overLimitNote: string;
  plainTextNote: string;
  checkButton: string;
  checkingButton: string;
  emptyError: string;
  tooLongError: string;
  genericError: string;
  clearInput: string;
  pasteClipboard: string;
  pasteDenied: string;
  pasteEmpty: string;
  safeGuarantee: string;
  showDemo: string;
  demoHint: string;
  copyReport: string;
  dnsSkippedNote: string;
  dnsStatusOk: string;
  dnsTimeout: string;
  dnsError: string;
  scoreLabel: string;
  samplesLabel: string;
  sampleBadge: string;
  privacyNote: string;
  loadingTitle: string;
  loadingSub: string;
  steps: { step: string; title: string; body: string }[];
  verdictWord: string;
  sampleInputBadge: string;
  simulatedBadge: string;
  riskUnit: string;
  why: string;
  reasonsOne: (n: number) => string;
  scoringOne: (n: number) => string;
  whatToDo: string;
  truncatedNote: string;
  evidenceTag: string;
  showEvidence: string;
  hideEvidence: string;
  warRoom: string;
  evidenceIntro: string;
  liveCount: (n: number) => string;
  findingsCount: (n: number) => string;
  waterfall: string;
  rawScoreLabel: (raw: number) => string;
  rawClamped: (raw: number) => string;
  noScoring: string;
  ruleLedger: string;
  dnsHeading: string;
  noDomain: string;
  indicatorsHeading: string;
  noIndicators: string;
  copyIndicators: string;
  copySummary: string;
  copy: string;
  copied: string;
  copyFailed: string;
  evidenceNote: string;
  evidenceLoading: string;
  graphHeading: string;
  graphHint: string;
  graphAria: string;
  graphColInput: string;
  graphColRules: string;
  graphColLive: string;
  graphColVerdict: string;
  graphSelectHint: string;
  zoomIn: string;
  zoomOut: string;
  resetZoom: string;
  legendSafe: string;
  legendDanger: string;
  dnsNoRecords: string;
  dnsCheckUnavailable: string;
  dnsSkipped: string;
  dnsLiveDoh: string;
  rdapHeading: string;
  rdapNotAvailable: string;
  rdapSkipped: string;
  rdapAgeLabel: (days: number) => string;
  updateAvailable: string;
  refresh: string;
  share: string;
  reportButton: string;
  reportCopied: string;
  reportCopyFailed: string;
  aiExplain: string;
  aiConsent: string;
  aiConsentEnglish: string;
  aiConsentConfirm: string;
  aiGenerating: string;
  aiPill: string;
  aiFailure: string;
  aiNote: string;
  aiAskLabel: string;
  aiAskPlaceholder: string;
  aiAskButton: string;
  aiAskSending: string;
  aiAskNote: string;
  aiAskError: string;
  aiSuggestions: string[];
  forwardFamily: string;
  forwardCopied: string;
  shareTitle: string;
  shareCardAlt: string;
  downloadPng: string;
  shareNative: string;
  shareFallback: string;
  shareCancelled: string;
  sharePreparing: string;
  shareFailed: string;
  close: string;
  historyTitle: string;
  historyEmpty: string;
  historyNote: string;
  clearHistory: string;
  removeEntry: string;
  confirmClear: string;
  confirmYes: string;
  cancel: string;
  checkAgain: string;
  aboutTitle: string;
  aboutIntro: string;
  aboutHowTitle: string;
  aboutHow: string[];
  aboutRealTitle: string;
  aboutRealBody: string;
  aboutPrivacyTitle: string;
  aboutPrivacyBody: string;
  aboutLimitsTitle: string;
  aboutLimitsBody: string;
  aboutRulesTitle: string;
  rules: RuleRef[];
  aboutBuilt: string;
  footerNote: string;
  madeIn: string;
  builtFor: string;
  verdictAria: (verdict: string, score: number) => string;
  riskAria: (score: number) => string;
  waterfallAria: (score: number) => string;
  cardVerdict: string;
  cardWhy: (n: number) => string;
  cardAdvice: string;
  cardFooter: string;
  cardTagline: string;
  cardCheckedWith: string;
}

const RULES: Record<Language, RuleRef[]> = {
  roman: [
    { ruleId: 'PK-001', points: '+30', text: 'Brand name ki naqal (official domain ke ilawa)' },
    { ruleId: 'PK-002', points: '+30 / +25', text: 'Lalach ya dhamki, ya OTP/PIN ki request' },
    { ruleId: 'PK-003', points: '+15', text: 'Lure ke sath shortener ya raw-IP link' },
    { ruleId: 'PK-004', points: '+20', text: 'Local scam pattern (parcel, utility bill, loan/inam, group task) + link ya request' },
    { ruleId: 'PK-005', points: '+25', text: 'Prize ya paisay ka dawa + amount + claim/click, bina link' },
    { ruleId: 'DOM-001', points: '+15', text: 'Punycode (xn--) domain' },
    { ruleId: 'DOM-002', points: '+15', text: 'High-entropy (random) domain naam' },
    { ruleId: 'DOM-003', points: '+10', text: 'Bohot zyada subdomain levels (4+)' },
    { ruleId: 'DOM-004', points: '+10', text: 'Mashkook TLD (.xyz, .top, …) — .pk par kabhi nahi' },
    { ruleId: 'DOM-005', points: '+20', text: 'RDAP: domain 30 din se naya (best effort, may be unavailable)' },
    { ruleId: 'URL-001', points: '+15', text: 'URL mein credentials ya raw-IP host' },
    { ruleId: 'DNS-001', points: '+10', text: 'Live DoH: domain resolve nahi hota (NXDOMAIN)' },
    { ruleId: 'DNS-002', points: '+10', text: 'Lookalike par MX/SPF/DMARC nahi (live)' },
    { ruleId: 'COR-001', points: '+10', text: 'Do ya zyada category ke findings' },
  ],
  english: [
    { ruleId: 'PK-001', points: '+30', text: 'Brand lookalike on a non-official domain' },
    { ruleId: 'PK-002', points: '+30 / +25', text: 'Lure or urgency, or an OTP/PIN request' },
    { ruleId: 'PK-003', points: '+15', text: 'Shortener or raw-IP link inside a lure' },
    { ruleId: 'PK-004', points: '+20', text: 'Local scam pattern (parcel, utility bill, loan/prize, group task) with a link or request' },
    { ruleId: 'PK-005', points: '+25', text: 'Prize or money claim + amount + claim/click, without a link' },
    { ruleId: 'DOM-001', points: '+15', text: 'Punycode (xn--) domain' },
    { ruleId: 'DOM-002', points: '+15', text: 'High-entropy (random) domain name' },
    { ruleId: 'DOM-003', points: '+10', text: 'Excessive subdomain depth (4+)' },
    { ruleId: 'DOM-004', points: '+10', text: 'Suspicious TLD (.xyz, .top, …) — never .pk' },
    { ruleId: 'DOM-005', points: '+20', text: 'RDAP: domain younger than 30 days (best effort, may be unavailable)' },
    { ruleId: 'URL-001', points: '+15', text: 'Credentials in URL or raw-IP host' },
    { ruleId: 'DNS-001', points: '+10', text: 'Live DoH: domain does not resolve (NXDOMAIN)' },
    { ruleId: 'DNS-002', points: '+10', text: 'Lookalike has no MX/SPF/DMARC (live)' },
    { ruleId: 'COR-001', points: '+10', text: 'Findings across two or more categories' },
  ],
  urdu: [
    { ruleId: 'PK-001', points: '+30', text: 'غیر سرکاری ڈومین پر برانڈ کی نقل' },
    { ruleId: 'PK-002', points: '+30 / +25', text: 'لالچ یا دھمکی، یا OTP/PIN کی درخواست' },
    { ruleId: 'PK-003', points: '+15', text: 'لالچ کے ساتھ شارٹ لنک یا خام IP لنک' },
    { ruleId: 'PK-004', points: '+20', text: 'مقامی سکیم پیٹرن (پارسل، یوٹیلیٹی بل، قرض/انعام، گروپ ٹاسک) + لنک یا درخواست' },
    { ruleId: 'PK-005', points: '+25', text: 'انعام یا پیسے کا دعویٰ + رقم + claim/click، بغیر لنک' },
    { ruleId: 'DOM-001', points: '+15', text: 'پنی کوڈ (xn--) ڈومین' },
    { ruleId: 'DOM-002', points: '+15', text: 'بے ترتیب (ہائی اینٹروپی) ڈومین نام' },
    { ruleId: 'DOM-003', points: '+10', text: 'ضرورت سے زیادہ سب ڈومین لیولز (4+)' },
    { ruleId: 'DOM-004', points: '+10', text: 'مشکوک TLD (.xyz، .top، …) — .pk پر کبھی نہیں' },
    { ruleId: 'DOM-005', points: '+20', text: 'RDAP: ڈومین 30 دن سے نیا (best effort, may be unavailable)' },
    { ruleId: 'URL-001', points: '+15', text: 'URL میں اسناد یا خام IP ہوسٹ' },
    { ruleId: 'DNS-001', points: '+10', text: 'لائیو DoH: ڈومین حل نہیں ہوتا (NXDOMAIN)' },
    { ruleId: 'DNS-002', points: '+10', text: 'نقل پر MX/SPF/DMARC نہیں (لائیو)' },
    { ruleId: 'COR-001', points: '+10', text: 'دو یا زیادہ اقسام کے نتائج' },
  ],
};

export const UI: Record<Language, UiStrings> = {
  roman: {
    langToggleLabel: 'Zaban badlein',
    brandTagline: 'Phishing checker for Pakistan',
    navCheck: 'Check',
    navHistory: 'History',
    navAbout: 'About',
    heroKicker: 'Pakistan ka phishing checker',
    browserFirst: 'Browser-first',
    heroTitleA: 'Trap hai ya',
    heroTitleB: 'safe?',
    pitch:
      'Pakistanis get fake JazzCash, Easypaisa, bank and NADRA messages every day. Paste it, and MHZALY tells you in 10 seconds if it is a trap, and why.',
    heroLiveDns: 'Live DNS signal',
    heroRules: 'Deterministic rules',
    heroNoAccount: 'No account needed',
    checkerTitle: 'Kya check karna hai?',
    checkerHelp: 'SMS, WhatsApp message, link, domain ya log paste karein.',
    valueStrip: 'Link, SMS ya domain paste karein. 10 second mein jawab.',
    maxBadge: '8 KB max',
    checkingBadge: 'Checking',
    textareaLabel: 'Paste a suspicious SMS, WhatsApp message, link, domain or log',
    placeholder: 'Yahan shak wala SMS, WhatsApp message, link ya domain paste karein',
    bytesLabel: 'bytes',
    overLimitNote: '8 KB par truncate hoga',
    plainTextNote: 'Plain text only · no links are opened',
    checkButton: 'Check karein',
    checkingButton: 'Check ho raha hai...',
    emptyError: 'Pehle kuch paste karein',
    tooLongError: 'Text 8000 huroof se zyada hai, chhota karein',
    clearInput: 'Text saaf karein',
    pasteClipboard: 'Clipboard se paste karein',
    pasteDenied: 'Clipboard permission nahi mili. Manually paste karein (Ctrl+V).',
    pasteEmpty: 'Clipboard khali hai.',
    safeGuarantee: 'Yeh guarantee nahi hai. Phir bhi OTP, PIN ya CNIC kisi ko na dein.',
    showDemo: 'Show me a trap',
    demoHint: 'Scripted demo with simulated lookups — every finding is labelled SIMULATED.',
    copyReport: 'Copy Markdown report',
    dnsSkippedNote: 'Live DNS sirf pehle 3 domains ka hua; baqi skip kar diye gaye.',
    dnsStatusOk: 'OK',
    dnsTimeout: 'TIMEOUT',
    dnsError: 'ERROR',
    scoreLabel: 'Score',
    genericError:
      'Analysis mukammal nahi ho saka. Aap ka text kisi server par save nahi hua. Dobara koshish karein.',
    samplesLabel: 'Try a sample input',
    sampleBadge: 'Sample',
    privacyNote:
      'Your text is analyzed in your browser and never uploaded. Only domain names are sent to public DNS resolvers and our RDAP proxy. If you tap the AI button, only structured findings (verdict, score, ruleIds, short titles, matched evidence snippets and defanged indicators) are sent through our Cloudflare Pages Function and private Cloudflare Worker to Cloudflare Workers AI (Mistral Small 3.1 24B by Mistral AI or Meta Llama 3.3 70B by Meta, run on Cloudflare); in follow-up Q&A, the structured findings and the short question you type are also sent. Your pasted message is never sent.',
    loadingTitle: 'Rules chal rahe hain · live DNS check ho raha hai…',
    loadingSub:
      'Aam taur par 10 second se kam. DNS timeout par hum “check unavailable” dikhate hain, guess nahi karte.',
    steps: [
      {
        step: '01',
        title: 'Paste the message',
        body: 'SMS, WhatsApp, a link, a domain or a log. Nothing is uploaded as a file.',
      },
      {
        step: '02',
        title: 'Rules + live DNS',
        body: 'Deterministic phishing rules run locally; only the domain names go to public DNS.',
      },
      {
        step: '03',
        title: 'See the why',
        body: 'A plain verdict, 2-3 reasons and exact evidence for every point. No black box.',
      },
    ],
    verdictWord: 'Verdict',
    sampleInputBadge: 'Sample input',
    simulatedBadge: 'Simulated',
    riskUnit: '/ 100 risk',
    why: 'Kyun?',
    reasonsOne: (n) => `${n} reason${n === 1 ? '' : 's'}`,
    scoringOne: (n) => `${n} scoring finding${n === 1 ? '' : 's'}`,
    whatToDo: 'Kya karein',
    truncatedNote: 'Input 8 KB se bara tha. Sirf pehle 8 KB ka analysis hua hai.',
    evidenceTag: 'Evidence',
    showEvidence: 'Show evidence',
    hideEvidence: 'Hide evidence',
    warRoom: 'War room · evidence',
    evidenceIntro:
      'Every reason above points to a finding below. Live checks and deterministic rules are labelled separately.',
    liveCount: (n) => `${n} live`,
    findingsCount: (n) => `${n} finding${n === 1 ? '' : 's'}`,
    waterfall: 'Score waterfall',
    rawScoreLabel: (raw) => `Raw score ${raw} of 100`,
    rawClamped: (raw) => `Raw ${raw} → clamped to 100`,
    noScoring: 'No scoring findings.',
    ruleLedger: 'Rule ledger',
    dnsHeading: 'DNS results · live DoH',
    noDomain: 'No domain was found, so no DNS lookup was needed.',
    indicatorsHeading: 'Extracted indicators',
    noIndicators: 'No URLs, domains, IPs, phone numbers or CNICs were extracted.',
    copyIndicators: 'Copy indicators',
    copySummary: 'Copy summary',
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Copy nahi hua',
    evidenceNote:
      'Evidence is shown as plain text. Input is never rendered as HTML, and suspicious links are never made clickable. A failed live check says “check unavailable”; it is never turned into a guessed result.',
    evidenceLoading: 'Evidence panel load ho raha hai…',
    graphHeading: 'Evidence graph',
    graphHint: 'Node par click karein to uska poora raasta highlight hoga. Drag se pan karein, buttons se zoom.',
    graphAria: 'Evidence graph with four columns: input, rules, live signals and verdict',
    graphColInput: 'Input',
    graphColRules: 'Rules',
    graphColLive: 'Live signals',
    graphColVerdict: 'Verdict',
    graphSelectHint: 'Click a node to highlight its path. Drag to pan, use the buttons to zoom.',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetZoom: 'Reset view',
    legendSafe: 'safe',
    legendDanger: 'danger',
    dnsNoRecords: 'No records returned',
    dnsCheckUnavailable: 'Check unavailable',
    dnsSkipped: 'Skipped',
    dnsLiveDoh: 'Live DoH',
    rdapHeading: 'RDAP · domain age',
    rdapNotAvailable: 'Not available',
    rdapSkipped: 'Skipped',
    rdapAgeLabel: (days) => `${days} day${days === 1 ? '' : 's'} old`,
    updateAvailable: 'Naya version available',
    refresh: 'Refresh',
    share: 'Share',
    reportButton: 'Report banayein',
    reportCopied: 'Copied',
    reportCopyFailed: 'Copy nahi hua',
    aiExplain: 'AI se samjhayein',
    aiConsent: 'Is ke liye sirf structured findings Cloudflare Workers AI (Mistral Small ya Meta Llama model, hamare private Cloudflare Worker ke zariye) ko bheje jayenge. Pura pasted message nahi bheja jata.',
    aiConsentEnglish: 'For this, only structured findings will be sent to Cloudflare Workers AI (Mistral Small or Meta Llama model, via our private Cloudflare Worker). The pasted message is not sent.',
    aiConsentConfirm: 'Haan, samjhayein',
    aiGenerating: 'AI samjha raha hai…',
    aiPill: 'AI-GENERATED',
    aiFailure: 'AI abhi available nahi, baaqi check theek hai',
    aiNote: 'AI sirf upar diye gaye findings samjhata hai; verdict aur score sirf rules aur live checks se bante hain.',
    aiAskLabel: 'Aur poochein (is check ke baare mein)',
    aiAskPlaceholder: 'Misal: ab main kya karun?',
    aiAskButton: 'Poochein',
    aiAskSending: 'AI jawab de raha hai…',
    aiAskNote: 'Sirf aap ka likha hua sawal aur upar diye findings hamare private Cloudflare Worker ke zariye Cloudflare Workers AI (Mistral Small / Meta Llama) ko bheje jate hain; pasted message nahi jata. Jawab verdict ko nahi badalta.',
    aiAskError: 'AI abhi available nahi, baaqi check theek hai',
    aiSuggestions: ['Ab main kya karun?', 'Yeh link khatarnak kyun hai?', 'Kya main bank ko call karun?'],
    forwardFamily: 'Forward to family',
    forwardCopied: 'Forward text copied',
    shareTitle: 'Share this verdict',
    shareCardAlt: 'MHZALY verdict card with score, reasons and advice',
    downloadPng: 'Download PNG',
    shareNative: 'Share',
    shareFallback: 'Web Share is not available here, so the card was downloaded instead.',
    shareCancelled: 'Share cancelled.',
    sharePreparing: 'Card ban raha hai…',
    shareFailed: 'Share nahi ho saka. PNG download kar ke bhejein.',
    close: 'Close',
    historyTitle: 'Recent checks',
    historyEmpty: 'Abhi koi check nahi. Check screen par kuch paste kar ke dekhein.',
    historyNote:
      'History sirf isi browser mein save hoti hai (max 50 entries). Aap kabhi bhi clear kar sakte hain.',
    clearHistory: 'Clear history',
    removeEntry: 'Remove this check',
    confirmClear: 'Sab clear karein?',
    confirmYes: 'Yes, clear',
    cancel: 'Cancel',
    checkAgain: 'Check again',
    aboutTitle: 'About MHZALY',
    aboutIntro:
      'MHZALY is a mobile-first phishing checker made for Pakistan. Paste a suspicious SMS, WhatsApp message, link, domain, IP or log and get a plain verdict — SAFE, SUSPICIOUS or DANGEROUS — with 2–3 reasons, a risk score, exact evidence and a clear “Kya karein”.',
    aboutHowTitle: 'How it works',
    aboutHow: [
      'Deterministic rules run fully in your browser: brand lookalikes, Pakistani lure language, OTP/PIN/CNIC requests, shorteners, punycode, random domains, subdomain depth, suspicious TLDs and URL credentials.',
      'Live signals are limited: at most 3 domains are sent to public DNS-over-HTTPS (Cloudflare, falling back to Google), and to RDAP for domain age using the IANA bootstrap list and the registry’s own RDAP service (best effort, may be unavailable). Each lookup has a 4 second timeout.',
      'Every finding carries points, exact evidence and a provenance tag: LIVE SIGNAL, RULE MATCH or SIMULATED. If a live lookup fails, MHZALY says “check unavailable” and never guesses.',
      'The score is clamped to 0–100: 0–24 SAFE, 25–49 SUSPICIOUS, 50–100 DANGEROUS. Zero-point observations (DNS-000, DNS-ERR, SAFE-001, SAFE-002) keep the reason list honest.',
    ],
    aboutRealTitle: 'Real signals vs heuristics',
    aboutRealBody:
      'Live DNS results and RDAP registration age (when available) are real, checkable signals. RDAP is best effort and may be unavailable (for example .pk has no RDAP service in the IANA bootstrap list). Language detection, brand similarity and domain shape are heuristics: they are designed to catch common Pakistani phishing patterns and can produce false positives and false negatives.',
    aboutPrivacyTitle: 'Privacy',
    aboutPrivacyBody:
      'Your text is analysed in your browser and never uploaded. Only domain names leave the device, to public DNS resolvers and our same-origin RDAP proxy. Optional AI explanation is off by default: only if you tap “AI se samjhayein”, structured findings (verdict, score, ruleIds, short titles, matched evidence snippets of max 200 characters, max 8 findings, defanged indicators) are sent through our same-origin Cloudflare Pages Function to our private Cloudflare Worker (ollama-cloud.mhzaly.workers.dev), which calls Cloudflare Workers AI: Mistral Small 3.1 24B (Mistral AI) or Meta Llama 3.3 70B (Meta), run on Cloudflare. In follow-up Q&A, the same structured findings and the short question you type are sent. The pasted message and history are never sent, and AI output never changes the score or verdict. There is no login, no analytics and no server-side text storage. History and language preference stay in this browser’s localStorage and can be cleared any time.',
    aboutLimitsTitle: 'Limits',
    aboutLimitsBody:
      'This is a helper, not a guarantee. A SAFE verdict does not prove a message is harmless and DANGEROUS does not prove fraud. Never share an OTP, PIN or CNIC; verify through the bank or company’s official website or helpline.',
    aboutRulesTitle: 'Rules and points',
    rules: RULES.roman,
    aboutBuilt: 'Built for Banao Express',
    footerNote:
      'Heuristic checker, not a guarantee. False positives and false negatives are possible.',
    madeIn: 'MHZALY · Made in Pakistan',
    builtFor: 'Built for Banao Express',
    verdictAria: (verdict, score) => `Verdict: ${verdict}. Risk score ${score} out of 100.`,
    riskAria: (score) => `Risk score ${score} out of 100`,
    waterfallAria: (score) => `Risk score waterfall. Total ${score} out of 100.`,
    cardVerdict: 'VERDICT',
    cardWhy: (n) => `WHY · ${n} REASON${n === 1 ? '' : 'S'}`,
    cardAdvice: 'WHAT TO DO',
    cardFooter: 'mhzaly-phish.pages.dev',
    cardTagline: 'PAKISTANI PHISHING CHECKER',
    cardCheckedWith: 'Checked with MHZALY',
  },
  english: {
    langToggleLabel: 'Change language',
    brandTagline: 'Phishing checker for Pakistan',
    navCheck: 'Check',
    navHistory: 'History',
    navAbout: 'About',
    heroKicker: 'Pakistan’s phishing checker',
    browserFirst: 'Browser-first',
    heroTitleA: 'Is this a trap or',
    heroTitleB: 'safe?',
    pitch:
      'Pakistanis get fake JazzCash, Easypaisa, bank and NADRA messages every day. Paste it, and MHZALY tells you in 10 seconds if it is a trap, and why.',
    heroLiveDns: 'Live DNS signal',
    heroRules: 'Deterministic rules',
    heroNoAccount: 'No account needed',
    checkerTitle: 'What do you want to check?',
    checkerHelp: 'Paste an SMS, WhatsApp message, link, domain or log.',
    valueStrip: 'Paste a link, SMS or domain. Answer in 10 seconds.',
    maxBadge: '8 KB max',
    checkingBadge: 'Checking',
    textareaLabel: 'Paste a suspicious SMS, WhatsApp message, link, domain or log',
    placeholder: 'Paste a suspicious SMS, WhatsApp message, link or domain here',
    bytesLabel: 'bytes',
    overLimitNote: 'will be truncated at 8 KB',
    plainTextNote: 'Plain text only · no links are opened',
    checkButton: 'Check karein',
    checkingButton: 'Check ho raha hai...',
    emptyError: 'Paste something first',
    tooLongError: 'Text is longer than 8000 characters, please shorten it',
    clearInput: 'Clear text',
    pasteClipboard: 'Paste from clipboard',
    pasteDenied: 'Clipboard permission not available. Paste manually (Ctrl+V).',
    pasteEmpty: 'Clipboard is empty.',
    safeGuarantee: 'This is not a guarantee. Still, never give your OTP, PIN or CNIC to anyone.',
    showDemo: 'Show me a trap',
    demoHint: 'Scripted demo with simulated lookups — every finding is labelled SIMULATED.',
    copyReport: 'Copy Markdown report',
    dnsSkippedNote: 'Live DNS ran for the first 3 domains only; the rest were skipped.',
    dnsStatusOk: 'OK',
    dnsTimeout: 'TIMEOUT',
    dnsError: 'ERROR',
    scoreLabel: 'Score',
    genericError:
      'The analysis could not finish. Your text was not saved anywhere. Please try again.',
    samplesLabel: 'Try a sample input',
    sampleBadge: 'Sample',
    privacyNote:
      'Your text is analyzed in your browser and never uploaded. Only domain names are sent to public DNS resolvers and our RDAP proxy. If you tap the AI button, only structured findings (verdict, score, ruleIds, short titles, matched evidence snippets and defanged indicators) are sent through our Cloudflare Pages Function and private Cloudflare Worker to Cloudflare Workers AI (Mistral Small 3.1 24B by Mistral AI or Meta Llama 3.3 70B by Meta, run on Cloudflare); in follow-up Q&A, the structured findings and the short question you type are also sent. Your pasted message is never sent.',
    loadingTitle: 'Rules are running · live DNS check in progress…',
    loadingSub:
      'Usually under 10 seconds. On a DNS timeout we show “check unavailable” and never guess.',
    steps: [
      {
        step: '01',
        title: 'Paste the message',
        body: 'SMS, WhatsApp, a link, a domain or a log. Nothing is uploaded as a file.',
      },
      {
        step: '02',
        title: 'Rules + live DNS',
        body: 'Deterministic phishing rules run locally; only the domain names go to public DNS.',
      },
      {
        step: '03',
        title: 'See the why',
        body: 'A plain verdict, 2-3 reasons and exact evidence for every point. No black box.',
      },
    ],
    verdictWord: 'Verdict',
    sampleInputBadge: 'Sample input',
    simulatedBadge: 'Simulated',
    riskUnit: '/ 100 risk',
    why: 'Why?',
    reasonsOne: (n) => `${n} reason${n === 1 ? '' : 's'}`,
    scoringOne: (n) => `${n} scoring finding${n === 1 ? '' : 's'}`,
    whatToDo: 'What to do',
    truncatedNote: 'The input was larger than 8 KB. Only the first 8 KB was analysed.',
    evidenceTag: 'Evidence',
    showEvidence: 'Show evidence',
    hideEvidence: 'Hide evidence',
    warRoom: 'War room · evidence',
    evidenceIntro:
      'Every reason above points to a finding below. Live checks and deterministic rules are labelled separately.',
    liveCount: (n) => `${n} live`,
    findingsCount: (n) => `${n} finding${n === 1 ? '' : 's'}`,
    waterfall: 'Score waterfall',
    rawScoreLabel: (raw) => `Raw score ${raw} of 100`,
    rawClamped: (raw) => `Raw ${raw} → clamped to 100`,
    noScoring: 'No scoring findings.',
    ruleLedger: 'Rule ledger',
    dnsHeading: 'DNS results · live DoH',
    noDomain: 'No domain was found, so no DNS lookup was needed.',
    indicatorsHeading: 'Extracted indicators',
    noIndicators: 'No URLs, domains, IPs, phone numbers or CNICs were extracted.',
    copyIndicators: 'Copy indicators',
    copySummary: 'Copy summary',
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Copy failed',
    evidenceNote:
      'Evidence is shown as plain text. Input is never rendered as HTML, and suspicious links are never made clickable. A failed live check says “check unavailable”; it is never turned into a guessed result.',
    evidenceLoading: 'Loading the evidence panel…',
    graphHeading: 'Evidence graph',
    graphHint: 'Click a node to highlight its full path. Drag to pan, use the buttons to zoom.',
    graphAria: 'Evidence graph with four columns: input, rules, live signals and verdict',
    graphColInput: 'Input',
    graphColRules: 'Rules',
    graphColLive: 'Live signals',
    graphColVerdict: 'Verdict',
    graphSelectHint: 'Click a node to highlight its path. Drag to pan, use the buttons to zoom.',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetZoom: 'Reset view',
    legendSafe: 'safe',
    legendDanger: 'danger',
    dnsNoRecords: 'No records returned',
    dnsCheckUnavailable: 'Check unavailable',
    dnsSkipped: 'Skipped',
    dnsLiveDoh: 'Live DoH',
    rdapHeading: 'RDAP · domain age',
    rdapNotAvailable: 'Not available',
    rdapSkipped: 'Skipped',
    rdapAgeLabel: (days) => `${days} day${days === 1 ? '' : 's'} old`,
    updateAvailable: 'New version available',
    refresh: 'Refresh',
    share: 'Share',
    reportButton: 'Make report',
    reportCopied: 'Copied',
    reportCopyFailed: 'Copy failed',
    aiExplain: 'AI se samjhayein',
    aiConsent: 'Is ke liye sirf structured findings Cloudflare Workers AI (Mistral Small ya Meta Llama model, hamare private Cloudflare Worker ke zariye) ko bheje jayenge. Pura pasted message nahi bheja jata.',
    aiConsentEnglish: 'For this, only structured findings will be sent to Cloudflare Workers AI (Mistral Small or Meta Llama model, via our private Cloudflare Worker). The pasted message is not sent.',
    aiConsentConfirm: 'Yes, explain',
    aiGenerating: 'AI is explaining…',
    aiPill: 'AI-GENERATED',
    aiFailure: 'AI abhi available nahi, baaqi check theek hai',
    aiNote: 'AI only explains the findings above; the verdict and score come only from deterministic rules and live checks.',
    aiAskLabel: 'Ask a follow-up (about this check)',
    aiAskPlaceholder: 'e.g. What should I do now?',
    aiAskButton: 'Ask',
    aiAskSending: 'AI is answering…',
    aiAskNote: 'Only the question you type and the findings above are sent through our private Cloudflare Worker to Cloudflare Workers AI (Mistral Small / Meta Llama); the pasted message is not sent. The answer never changes the verdict.',
    aiAskError: 'AI abhi available nahi, baaqi check theek hai',
    aiSuggestions: ['What should I do now?', 'Why is this link dangerous?', 'Should I call my bank?'],
    forwardFamily: 'Forward to family',
    forwardCopied: 'Forward text copied',
    shareTitle: 'Share this verdict',
    shareCardAlt: 'MHZALY verdict card with score, reasons and advice',
    downloadPng: 'Download PNG',
    shareNative: 'Share',
    shareFallback: 'Web Share is not available here, so the card was downloaded instead.',
    shareCancelled: 'Share cancelled.',
    sharePreparing: 'Building the card…',
    shareFailed: 'Sharing failed. Download the PNG and send it instead.',
    close: 'Close',
    historyTitle: 'Recent checks',
    historyEmpty: 'No checks yet. Paste something on the Check screen to get started.',
    historyNote:
      'History is stored only in this browser (max 50 entries). You can clear it at any time.',
    clearHistory: 'Clear history',
    removeEntry: 'Remove this check',
    confirmClear: 'Clear everything?',
    confirmYes: 'Yes, clear',
    cancel: 'Cancel',
    checkAgain: 'Check again',
    aboutTitle: 'About MHZALY',
    aboutIntro:
      'MHZALY is a mobile-first phishing checker made for Pakistan. Paste a suspicious SMS, WhatsApp message, link, domain, IP or log and get a plain verdict — SAFE, SUSPICIOUS or DANGEROUS — with 2–3 reasons, a risk score, exact evidence and a clear “What to do”.',
    aboutHowTitle: 'How it works',
    aboutHow: [
      'Deterministic rules run fully in your browser: brand lookalikes, Pakistani lure language, OTP/PIN/CNIC requests, shorteners, punycode, random domains, subdomain depth, suspicious TLDs and URL credentials.',
      'Live signals are limited: at most 3 domains are sent to public DNS-over-HTTPS (Cloudflare, falling back to Google), and to RDAP for domain age using the IANA bootstrap list and the registry’s own RDAP service (best effort, may be unavailable). Each lookup has a 4 second timeout.',
      'Every finding carries points, exact evidence and a provenance tag: LIVE SIGNAL, RULE MATCH or SIMULATED. If a live lookup fails, MHZALY says “check unavailable” and never guesses.',
      'The score is clamped to 0–100: 0–24 SAFE, 25–49 SUSPICIOUS, 50–100 DANGEROUS. Zero-point observations (DNS-000, DNS-ERR, SAFE-001, SAFE-002) keep the reason list honest.',
    ],
    aboutRealTitle: 'Real signals vs heuristics',
    aboutRealBody:
      'Live DNS results and RDAP registration age (when available) are real, checkable signals. RDAP is best effort and may be unavailable (for example .pk has no RDAP service in the IANA bootstrap list). Language detection, brand similarity and domain shape are heuristics: they are designed to catch common Pakistani phishing patterns and can produce false positives and false negatives.',
    aboutPrivacyTitle: 'Privacy',
    aboutPrivacyBody:
      'Your text is analysed in your browser and never uploaded. Only domain names leave the device, to public DNS resolvers and our same-origin RDAP proxy. Optional AI explanation is off by default: only if you tap “AI se samjhayein”, structured findings (verdict, score, ruleIds, short titles, matched evidence snippets of max 200 characters, max 8 findings, defanged indicators) are sent through our same-origin Cloudflare Pages Function to our private Cloudflare Worker (ollama-cloud.mhzaly.workers.dev), which calls Cloudflare Workers AI: Mistral Small 3.1 24B (Mistral AI) or Meta Llama 3.3 70B (Meta), run on Cloudflare. In follow-up Q&A, the same structured findings and the short question you type are sent. The pasted message and history are never sent, and AI output never changes the score or verdict. There is no login, no analytics and no server-side text storage. History and language preference stay in this browser’s localStorage and can be cleared any time.',
    aboutLimitsTitle: 'Limits',
    aboutLimitsBody:
      'This is a helper, not a guarantee. A SAFE verdict does not prove a message is harmless and DANGEROUS does not prove fraud. Never share an OTP, PIN or CNIC; verify through the bank or company’s official website or helpline.',
    aboutRulesTitle: 'Rules and points',
    rules: RULES.english,
    aboutBuilt: 'Built for Banao Express',
    footerNote:
      'Heuristic checker, not a guarantee. False positives and false negatives are possible.',
    madeIn: 'MHZALY · Made in Pakistan',
    builtFor: 'Built for Banao Express',
    verdictAria: (verdict, score) => `Verdict: ${verdict}. Risk score ${score} out of 100.`,
    riskAria: (score) => `Risk score ${score} out of 100`,
    waterfallAria: (score) => `Risk score waterfall. Total ${score} out of 100.`,
    cardVerdict: 'VERDICT',
    cardWhy: (n) => `WHY · ${n} REASON${n === 1 ? '' : 'S'}`,
    cardAdvice: 'WHAT TO DO',
    cardFooter: 'mhzaly-phish.pages.dev',
    cardTagline: 'PAKISTANI PHISHING CHECKER',
    cardCheckedWith: 'Checked with MHZALY',
  },
  urdu: {
    langToggleLabel: 'زبان تبدیل کریں',
    brandTagline: 'پاکستان کے لیے فشنگ چیکر',
    navCheck: 'چیک کریں',
    navHistory: 'ہسٹری',
    navAbout: 'تعارف',
    heroKicker: 'پاکستان کا فشنگ چیکر',
    browserFirst: 'براؤزر میں محفوظ',
    heroTitleA: 'یہ جال ہے یا',
    heroTitleB: 'محفوظ؟',
    pitch:
      'پاکستانیوں کو روز جعلی JazzCash، Easypaisa، بینک اور NADRA پیغامات آتے ہیں۔ اسے پیسٹ کریں اور MHZALY 10 سیکنڈ میں بتائے گا کہ یہ جال ہے یا نہیں — اور کیوں۔',
    heroLiveDns: 'لائیو DNS اشارہ',
    heroRules: 'مقررہ اصول',
    heroNoAccount: 'اکاؤنٹ کی ضرورت نہیں',
    checkerTitle: 'کیا چیک کرنا ہے؟',
    checkerHelp: 'SMS، واٹس ایپ پیغام، لنک، ڈومین یا لاگ پیسٹ کریں۔',
    valueStrip: 'لنک، SMS یا ڈومین پیسٹ کریں۔ 10 سیکنڈ میں جواب۔',
    maxBadge: '8 KB زیادہ سے زیادہ',
    checkingBadge: 'چیک ہو رہا ہے',
    textareaLabel: 'مشکوک SMS، واٹس ایپ پیغام، لنک، ڈومین یا لاگ پیسٹ کریں',
    placeholder: 'یہاں مشکوک SMS، واٹس ایپ پیغام، لنک یا ڈومین پیسٹ کریں',
    bytesLabel: 'بائٹس',
    overLimitNote: '8 KB پر کاٹ دیا جائے گا',
    plainTextNote: 'صرف سادہ متن · کوئی لنک نہیں کھلتا',
    checkButton: 'چیک کریں',
    checkingButton: 'چیک ہو رہا ہے...',
    emptyError: 'پہلے کچھ پیسٹ کریں',
    tooLongError: 'متن 8000 حروف سے زیادہ ہے، اسے چھوٹا کریں',
    clearInput: 'متن صاف کریں',
    pasteClipboard: 'کلپ بورڈ سے پیسٹ کریں',
    pasteDenied: 'کلپ بورڈ کی اجازت نہیں ملی۔ خود پیسٹ کریں (Ctrl+V)۔',
    pasteEmpty: 'کلپ بورڈ خالی ہے۔',
    safeGuarantee: 'یہ ضمانت نہیں ہے۔ پھر بھی OTP، PIN یا شناختی کارڈ کسی کو نہ دیں۔',
    showDemo: 'Show me a trap',
    demoHint: 'نقلی ڈیمو — ہر نتیجہ SIMULATED کے لیبل کے ساتھ ہے۔',
    copyReport: 'Markdown رپورٹ کاپی کریں',
    dnsSkippedNote: 'لائیو DNS صرف پہلے 3 ڈومینز کے لیے چلا؛ باقی چھوڑ دیے گئے۔',
    dnsStatusOk: 'ٹھیک',
    dnsTimeout: 'ٹائم آؤٹ',
    dnsError: 'خرابی',
    scoreLabel: 'اسکور',
    genericError: 'تجزیہ مکمل نہیں ہو سکا۔ آپ کا متن کہیں محفوظ نہیں ہوا۔ دوبارہ کوشش کریں۔',
    samplesLabel: 'نمونہ آزمائیں',
    sampleBadge: 'نمونہ',
    privacyNote:
      'آپ کا متن آپ کے براؤزر میں تجزیہ ہوتا ہے اور کبھی اپ لوڈ نہیں ہوتا۔ صرف ڈومین نام عوامی DNS ریزولورز اور ہمارے RDAP پراکسی کو بھیجے جاتے ہیں۔ AI بٹن دبانے پر صرف structured findings (verdict، score، ruleIds، مختصر titles، matched evidence snippets اور defanged indicators) ہمارے Cloudflare Pages Function اور نجی Cloudflare Worker کے ذریعے Cloudflare Workers AI کو بھیجے جاتے ہیں، جو Cloudflare پر Mistral Small 3.1 24B (Mistral AI) یا Meta Llama 3.3 70B (Meta) چلاتا ہے؛ فالو اَپ Q&A میں وہی structured findings اور آپ کا لکھا ہوا مختصر سوال بھی بھیجا جاتا ہے۔ آپ کا پیسٹ کیا ہوا پیغام کبھی نہیں بھیجا جاتا۔',
    loadingTitle: 'اصول چل رہے ہیں · لائیو DNS چیک ہو رہا ہے…',
    loadingSub:
      'عام طور پر 10 سیکنڈ سے کم۔ DNS ٹائم آؤٹ پر ہم «چیک دستیاب نہیں» دکھاتے ہیں، اندازہ نہیں لگاتے۔',
    steps: [
      {
        step: '01',
        title: 'پیغام پیسٹ کریں',
        body: 'SMS، واٹس ایپ، لنک، ڈومین یا لاگ۔ کوئی فائل اپ لوڈ نہیں ہوتی۔',
      },
      {
        step: '02',
        title: 'اصول + لائیو DNS',
        body: 'مقررہ فشنگ اصول مقامی طور پر چلتے ہیں؛ صرف ڈومین نام عوامی DNS کو جاتے ہیں۔',
      },
      {
        step: '03',
        title: 'وجہ دیکھیں',
        body: 'سادہ فیصلہ، 2-3 وجوہات اور ہر نکتے کا ٹھیک شواہد۔ کوئی بلیک باکس نہیں۔',
      },
    ],
    verdictWord: 'فیصلہ',
    sampleInputBadge: 'نمونہ ان پٹ',
    simulatedBadge: 'نقلی ڈیمو',
    riskUnit: '/ 100 خطرہ',
    why: 'کیوں؟',
    reasonsOne: (n) => `${n} وجوہات`,
    scoringOne: (n) => `${n} اسکور کے عوامل`,
    whatToDo: 'کیا کریں',
    truncatedNote: 'ان پٹ 8 KB سے بڑا تھا۔ صرف پہلے 8 KB کا تجزیہ ہوا ہے۔',
    evidenceTag: 'شواہد',
    showEvidence: 'شواہد دکھائیں',
    hideEvidence: 'شواہد چھپائیں',
    warRoom: 'وار روم · شواہد',
    evidenceIntro:
      'اوپر دی گئی ہر وجہ نیچے کسی نتیجے کی طرف اشارہ کرتی ہے۔ لائیو چیک اور مقررہ اصول الگ الگ دکھائے گئے ہیں۔',
    liveCount: (n) => `${n} لائیو`,
    findingsCount: (n) => `${n} نتائج`,
    waterfall: 'اسکور واٹر فال',
    rawScoreLabel: (raw) => `خام اسکور ${raw} از 100`,
    rawClamped: (raw) => `خام ${raw} → 100 پر محدود`,
    noScoring: 'اسکور کے کوئی عوامل نہیں۔',
    ruleLedger: 'رول لیجر',
    dnsHeading: 'DNS نتائج · لائیو DoH',
    noDomain: 'کوئی ڈومین نہیں ملا، اس لیے DNS تلاش کی ضرورت نہیں۔',
    indicatorsHeading: 'نکالے گئے اشارے',
    noIndicators: 'کوئی URL، ڈومین، IP، فون نمبر یا شناختی کارڈ نہیں ملا۔',
    copyIndicators: 'اشارے کاپی کریں',
    copySummary: 'خلاصہ کاپی کریں',
    copy: 'کاپی کریں',
    copied: 'کاپی ہو گیا',
    copyFailed: 'کاپی نہیں ہوا',
    evidenceNote:
      'شواہد سادہ متن کے طور پر دکھائے جاتے ہیں۔ ان پٹ کو کبھی HTML کے طور پر پیش نہیں کیا جاتا، اور مشکوک لنکس کلک کے قابل نہیں بنائے جاتے۔ ناکام لائیو چیک «چیک دستیاب نہیں» کہتا ہے؛ اسے کبھی اندازے میں نہیں بدلا جاتا۔',
    evidenceLoading: 'شواہد کا پینل لوڈ ہو رہا ہے…',
    graphHeading: 'شواہد کا گراف',
    graphHint: 'کسی نوڈ پر کلک کریں تو پورا راستہ نمایاں ہوگا۔ گھسیٹ کر پین کریں، بٹنوں سے زوم کریں۔',
    graphAria: 'شواہد کا گراف: ان پٹ، اصول، لائیو اشارے اور فیصلہ',
    graphColInput: 'ان پٹ',
    graphColRules: 'اصول',
    graphColLive: 'لائیو اشارے',
    graphColVerdict: 'فیصلہ',
    graphSelectHint: 'راستہ نمایاں کرنے کے لیے نوڈ پر کلک کریں۔ گھسیٹ کر پین کریں، بٹنوں سے زوم کریں۔',
    zoomIn: 'زوم اِن',
    zoomOut: 'زوم آؤٹ',
    resetZoom: 'منظر بحال کریں',
    legendSafe: 'محفوظ',
    legendDanger: 'خطرہ',
    dnsNoRecords: 'کوئی ریکارڈ نہیں ملا',
    dnsCheckUnavailable: 'چیک دستیاب نہیں',
    dnsSkipped: 'چھوڑ دیا',
    dnsLiveDoh: 'لائیو DoH',
    rdapHeading: 'RDAP · ڈومین کی عمر',
    rdapNotAvailable: 'دستیاب نہیں',
    rdapSkipped: 'چھوڑ دیا',
    rdapAgeLabel: (days) => `${days} دن پرانا`,
    updateAvailable: 'نیا ورژن دستیاب ہے',
    refresh: 'ریفریش کریں',
    share: 'شیئر کریں',
    reportButton: 'رپورٹ بنائیں',
    reportCopied: 'کاپی ہو گیا',
    reportCopyFailed: 'کاپی نہیں ہوا',
    aiExplain: 'AI se samjhayein',
    aiConsent: 'Is ke liye sirf structured findings Cloudflare Workers AI (Mistral Small ya Meta Llama model, hamare private Cloudflare Worker ke zariye) ko bheje jayenge. Pura pasted message nahi bheja jata.',
    aiConsentEnglish: 'For this, only structured findings will be sent to Cloudflare Workers AI (Mistral Small or Meta Llama model, via our private Cloudflare Worker). The pasted message is not sent.',
    aiConsentConfirm: 'ہاں، سمجھائیں',
    aiGenerating: 'AI سمجھا رہا ہے…',
    aiPill: 'AI-GENERATED',
    aiFailure: 'AI abhi available nahi, baaqi check theek hai',
    aiNote: 'AI صرف اوپر دیے گئے findings سمجھاتا ہے؛ verdict اور score صرف rules اور live checks سے بنتے ہیں۔',
    aiAskLabel: 'مزید پوچھیں (اس چیک کے بارے میں)',
    aiAskPlaceholder: 'مثلاً: اب مجھے کیا کرنا چاہیے؟',
    aiAskButton: 'پوچھیں',
    aiAskSending: 'AI جواب دے رہا ہے…',
    aiAskNote: 'صرف آپ کا لکھا ہوا سوال اور اوپر دیے گئے findings ہمارے نجی Cloudflare Worker کے ذریعے Cloudflare Workers AI (Mistral Small / Meta Llama) کو بھیجے جاتے ہیں؛ پیسٹ کیا ہوا پیغام نہیں جاتا۔ جواب verdict کو نہیں بدلتا۔',
    aiAskError: 'AI ابھی دستیاب نہیں، باقی چیک ٹھیک ہے',
    aiSuggestions: ['اب مجھے کیا کرنا چاہیے؟', 'یہ لنک خطرناک کیوں ہے؟', 'کیا میں بینک کو کال کروں؟'],
    forwardFamily: 'گھر والوں کو بھیجیں',
    forwardCopied: 'آگے بھیجنے کا متن کاپی ہو گیا',
    shareTitle: 'یہ فیصلہ شیئر کریں',
    shareCardAlt: 'MHZALY فیصلہ کارڈ جس میں اسکور، وجوہات اور مشورہ ہے',
    downloadPng: 'PNG ڈاؤن لوڈ کریں',
    shareNative: 'شیئر کریں',
    shareFallback: 'یہاں Web Share دستیاب نہیں، اس لیے کارڈ ڈاؤن لوڈ کر دیا گیا ہے۔',
    shareCancelled: 'شیئر منسوخ ہو گیا۔',
    sharePreparing: 'کارڈ بن رہا ہے…',
    shareFailed: 'شیئر نہیں ہو سکا۔ PNG ڈاؤن لوڈ کر کے بھیجیں۔',
    close: 'بند کریں',
    historyTitle: 'حالیہ چیک',
    historyEmpty: 'ابھی کوئی چیک نہیں۔ چیک اسکرین پر کچھ پیسٹ کر کے دیکھیں۔',
    historyNote: 'ہسٹری صرف اسی براؤزر میں محفوظ ہے (زیادہ سے زیادہ 50)۔ جب چاہیں صاف کریں۔',
    clearHistory: 'ہسٹری صاف کریں',
    removeEntry: 'یہ چیک ہٹائیں',
    confirmClear: 'کیا واقعی سب صاف کریں؟',
    confirmYes: 'ہاں، صاف کریں',
    cancel: 'منسوخ',
    checkAgain: 'دوبارہ چیک کریں',
    aboutTitle: 'MHZALY کے بارے میں',
    aboutIntro:
      'MHZALY پاکستان کے لیے بنایا گیا موبائل فرسٹ فشنگ چیکر ہے۔ مشکوک SMS، واٹس ایپ پیغام، لنک، ڈومین، IP یا لاگ پیسٹ کریں اور سادہ فیصلہ پائیں — محفوظ، مشکوک یا خطرناک — 2-3 وجوہات، خطرے کا اسکور، ٹھیک شواہد اور واضح «کیا کریں» کے ساتھ۔',
    aboutHowTitle: 'یہ کیسے کام کرتا ہے',
    aboutHow: [
      'مقررہ اصول مکمل طور پر آپ کے براؤزر میں چلتے ہیں: برانڈ کی نقل، پاکستانی لالچ کی زبان، OTP/PIN/CNIC کی درخواست، شارٹ لنکس، پنی کوڈ، بے ترتیب ڈومین، سب ڈومین گہرائی، مشکوک TLD اور URL اسناد۔',
      'لائیو اشارے محدود ہیں: زیادہ سے زیادہ 3 ڈومین نام عوامی DNS-over-HTTPS (Cloudflare، پھر Google) کو، اور ڈومین کی عمر کے لیے RDAP کو IANA bootstrap فہرست اور رجسٹری کی اپنی RDAP سروس کے ذریعے بھیجے جاتے ہیں (RDAP: best effort, may be unavailable)۔ ہر تلاش کا ٹائم آؤٹ 4 سیکنڈ ہے۔',
      'ہر نتیجے کے ساتھ پوائنٹس، ٹھیک شواہد اور ماخذ کا لیبل ہوتا ہے: LIVE SIGNAL، RULE MATCH یا SIMULATED۔ لائیو تلاش ناکام ہو تو MHZALY «چیک دستیاب نہیں» کہتا ہے اور اندازہ نہیں لگاتا۔',
      'اسکور 0–100 پر محدود ہے: 0–24 محفوظ، 25–49 مشکوک، 50–100 خطرناک۔ صفر پوائنٹ کے مشاہدے (DNS-000، DNS-ERR، SAFE-001، SAFE-002) وجوہات کی فہرست کو ایماندار رکھتے ہیں۔',
    ],
    aboutRealTitle: 'اصلی اشارے بمقابلہ اندازے',
    aboutRealBody:
      'لائیو DNS نتائج اور RDAP رجسٹریشن عمر (جب دستیاب ہو) اصلی اور قابلِ جانچ اشارے ہیں۔ RDAP بہترین کوشش ہے اور دستیاب نہ ہو سکتا ہے (مثلاً .pk کے لیے IANA bootstrap فہرست میں RDAP سروس نہیں ہے)۔ زبان کی شناخت، برانڈ کی مماثلت اور ڈومین کی بناوٹ اندازے ہیں: یہ عام پاکستانی فشنگ طریقوں کو پکڑنے کے لیے بنائے گئے ہیں اور غلط مثبت یا غلط منفی نتائج دے سکتے ہیں۔',
    aboutPrivacyTitle: 'رازداری',
    aboutPrivacyBody:
      'آپ کا متن آپ کے براؤزر میں تجزیہ ہوتا ہے اور کبھی اپ لوڈ نہیں ہوتا۔ صرف ڈومین نام عوامی DNS ریزولورز اور ہمارے RDAP پراکسی کو جاتے ہیں۔ AI کی سہولت بطور ڈیفالٹ بند ہے: صرف «AI se samjhayein» دبانے پر structured findings (verdict، score، ruleIds، مختصر titles، زیادہ سے زیادہ 200 حروف کے matched evidence snippets، زیادہ سے زیادہ 8 findings اور defanged indicators) ہمارے same-origin Cloudflare Pages Function سے ہمارے نجی Cloudflare Worker (ollama-cloud.mhzaly.workers.dev) کے ذریعے Cloudflare Workers AI کو بھیجے جاتے ہیں، جو Cloudflare پر Mistral Small 3.1 24B (Mistral AI) یا Meta Llama 3.3 70B (Meta) چلاتا ہے۔ فالو اَپ Q&A میں وہی structured findings اور آپ کا لکھا ہوا مختصر سوال بھیجا جاتا ہے۔ آپ کا پیسٹ کیا ہوا پیغام اور ہسٹری کبھی نہیں بھیجے جاتے، اور AI کا جواب score یا verdict تبدیل نہیں کرتا۔ کوئی لاگ اِن، کوئی اینالیٹکس اور سرور پر متن کا کوئی ذخیرہ نہیں۔ ہسٹری اور زبان کی ترجیح اسی براؤزر کے localStorage میں رہتی ہے اور کبھی بھی صاف کی جا سکتی ہے۔',
    aboutLimitsTitle: 'حدود',
    aboutLimitsBody:
      'یہ ایک مددگار ہے، ضمانت نہیں۔ «محفوظ» کا مطلب یہ نہیں کہ پیغام بے ضرر ہے اور «خطرناک» فراڈ کا ثبوت نہیں۔ OTP، PIN یا شناختی کارڈ کبھی شیئر نہ کریں؛ بینک یا کمپنی کی آفیشل ویب سائٹ یا ہیلپ لائن سے تصدیق کریں۔',
    aboutRulesTitle: 'اصول اور پوائنٹس',
    rules: RULES.urdu,
    aboutBuilt: 'Built for Banao Express',
    footerNote: 'Heuristic checker, not a guarantee — یہ اندازے پر مبنی چیکر ہے، ضمانت نہیں۔ غلط مثبت اور منفی ممکن ہیں۔',
    madeIn: 'MHZALY · پاکستان میں بنایا گیا',
    builtFor: 'Built for Banao Express',
    verdictAria: (verdict, score) => `فیصلہ: ${verdict}۔ خطرے کا اسکور ${score} از 100۔`,
    riskAria: (score) => `خطرے کا اسکور ${score} از 100`,
    waterfallAria: (score) => `اسکور واٹر فال۔ کل ${score} از 100۔`,
    cardVerdict: 'فیصلہ',
    cardWhy: (n) => `کیوں · ${n} وجوہات`,
    cardAdvice: 'کیا کریں',
    cardFooter: 'mhzaly-phish.pages.dev',
    cardTagline: 'پاکستانی فشنگ چیکر',
    cardCheckedWith: 'Checked with MHZALY',
  },
};

export function getUi(lang: Language): UiStrings {
  return UI[lang] ?? UI.roman;
}
