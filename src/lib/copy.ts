import type { FindingCategory, LocalizedText, Verdict } from './types';

export const VERDICT_META: Record<
  Verdict,
  { color: string; bg: string; border: string; label: string; urduLabel: string }
> = {
  SAFE: {
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.45)',
    label: 'SAFE',
    urduLabel: 'محفوظ',
  },
  SUSPICIOUS: {
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.5)',
    label: 'SUSPICIOUS',
    urduLabel: 'مشکوک',
  },
  DANGEROUS: {
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.12)',
    border: 'rgba(239, 68, 68, 0.5)',
    label: 'DANGEROUS',
    urduLabel: 'خطرناک',
  },
};

export const CATEGORY_LABELS: Record<
  Exclude<FindingCategory, 'observation'>,
  { roman: string; en: string; ur: string }
> = {
  brand: { roman: 'brand ki naqal', en: 'brand lookalike', ur: 'برانڈ کی نقل' },
  lure: { roman: 'lalach ya dhamki', en: 'lure or urgency', ur: 'لالچ یا دھمکی' },
  shortener: { roman: 'short ya raw-IP link', en: 'shortener / raw-IP link', ur: 'شارٹ یا خام IP لنک' },
  scam: { roman: 'local scam pattern', en: 'local scam pattern', ur: 'مقامی سکیم پیٹرن' },
  domain: { roman: 'mashkook domain', en: 'suspicious domain', ur: 'مشکوک ڈومین' },
  url: { roman: 'khatarnak URL', en: 'dangerous URL', ur: 'خطرناک URL' },
  dns: { roman: 'DNS signal', en: 'DNS signal', ur: 'DNS اشارہ' },
  correlation: { roman: 'kai اشارے', en: 'correlation', ur: 'متعدد اشارے' },
};

export const HEADLINES: Record<Verdict, LocalizedText> = {
  SAFE: {
    roman: 'Koi bara shak wala nishan nahi mila',
    en: 'No major red flags found',
    ur: 'کوئی بڑا مشکوک نشان نہیں ملا',
  },
  SUSPICIOUS: {
    roman: 'Shak wali cheez hai, ehtiyat karein',
    en: 'Suspicious, be careful',
    ur: 'مشکوک ہے، احتیاط کریں',
  },
  DANGEROUS: {
    roman: 'Khatarnak hai, click na karein',
    en: 'Dangerous, do not click',
    ur: 'خطرناک ہے، کلک نہ کریں',
  },
};

/** Always shown under a SAFE verdict. Never a guarantee. */
export const SAFE_GUARANTEE: LocalizedText = {
  roman: 'Yeh guarantee nahi hai. Phir bhi OTP, PIN ya CNIC kisi ko na dein.',
  en: 'This is not a guarantee. Still, never give your OTP, PIN or CNIC to anyone.',
  ur: 'یہ ضمانت نہیں ہے۔ پھر بھی OTP، PIN یا شناختی کارڈ کسی کو نہ دیں۔',
};

/** Honest zero-point hint for a MESSAGE with no link/domain/IP and no scoring rule. */
export const SAFE_NO_LINK_HINT: LocalizedText = {
  roman: 'Koi link nahi mila. Agar message paisay, OTP ya CNIC maangta hai to phir bhi ehtiyat karein.',
  en: 'No link was found. If the message asks for money, OTP or CNIC, still be careful.',
  ur: 'کوئی لنک نہیں ملا۔ اگر پیغام پیسے، OTP یا شناختی کارڈ مانگ رہا ہے تو پھر بھی احتیاط کریں۔',
};

export const ADVICE: Record<Verdict, LocalizedText> = {
  SAFE: {
    roman: 'Yeh guarantee nahi hai. Phir bhi OTP, PIN ya CNIC kisi ko na dein.',
    en: 'This is not a guarantee. Still, never give your OTP, PIN, CNIC or card number to anyone.',
    ur: 'یہ ضمانت نہیں ہے۔ پھر بھی OTP، PIN، شناختی کارڈ یا کارڈ نمبر کسی کو نہ دیں۔',
  },
  SUSPICIOUS: {
    roman:
      '1) Link par click na karein. 2) OTP, PIN, CNIC ya card number kisi ko na dein. 3) Apne bank ya telco ki official app ya website se khud check karein. 4) Report karein: bank ya telco ko, aur FIA NR3C ko — contact sirf official website par khud verify karein.',
    en: '1) Do not click the link. 2) Never give your OTP, PIN, CNIC or card number to anyone. 3) Check it yourself on your bank or telecom company’s official app or website. 4) Report it to your bank or telecom company and to FIA NR3C — verify the contact on the official website yourself.',
    ur: '1) لنک پر کلک نہ کریں۔ 2) OTP، PIN، شناختی کارڈ یا کارڈ نمبر کسی کو نہ دیں۔ 3) اپنے بینک یا ٹیلی کام کمپنی کی آفیشل ایپ یا ویب سائٹ سے خود چیک کریں۔ 4) رپورٹ کریں: بینک یا ٹیلی کام کمپنی کو، اور FIA NR3C کو — رابطہ صرف آفیشل ویب سائٹ سے خود تصدیق کریں۔',
  },
  DANGEROUS: {
    roman:
      '1) Link par click na karein. 2) OTP, PIN, CNIC ya card number kisi ko na dein. 3) Apne bank ya telco ki official app ya website se khud check karein. 4) Report karein: bank ya telco ko, aur FIA NR3C ko — contact sirf official website par khud verify karein.',
    en: '1) Do not click the link. 2) Never give your OTP, PIN, CNIC or card number to anyone. 3) Check it yourself on your bank or telecom company’s official app or website. 4) Report it to your bank or telecom company and to FIA NR3C — verify the contact on the official website yourself.',
    ur: '1) لنک پر کلک نہ کریں۔ 2) OTP، PIN، شناختی کارڈ یا کارڈ نمبر کسی کو نہ دیں۔ 3) اپنے بینک یا ٹیلی کام کمپنی کی آفیشل ایپ یا ویب سائٹ سے خود چیک کریں۔ 4) رپورٹ کریں: بینک یا ٹیلی کام کمپنی کو، اور FIA NR3C کو — رابطہ صرف آفیشل ویب سائٹ سے خود تصدیق کریں۔',
  },
};

export const PRIVACY_NOTE =
  'Your text is analyzed in your browser and never uploaded. Only domain names are sent to public DNS resolvers and our RDAP proxy. If you tap the AI button, only structured findings are sent through our Cloudflare Pages Function and private Cloudflare Worker to Cloudflare Workers AI (Mistral Small 3.1 24B by Mistral AI or Meta Llama 3.3 70B by Meta, run on Cloudflare); in follow-up Q&A, the structured findings and the short question you type are also sent. Your pasted message is never sent.';

export const PITCH =
  'Pakistanis get fake JazzCash, Easypaisa, bank and NADRA messages every day. Paste it, and MHZALY tells you in 10 seconds if it is a trap, and why.';

export const CATEGORY_COLORS: Record<
  'brand' | 'lure' | 'shortener' | 'scam' | 'domain' | 'url' | 'dns' | 'correlation' | 'observation',
  string
> = {
  brand: '#00F0FF',
  lure: '#F59E0B',
  shortener: '#A78BFA',
  scam: '#FB7185',
  domain: '#60A5FA',
  url: '#F472B6',
  dns: '#34D399',
  correlation: '#FB923C',
  observation: '#64748B',
};
