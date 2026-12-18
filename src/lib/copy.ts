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
  domain: { roman: 'mashkook domain', en: 'suspicious domain', ur: 'مشکوک ڈومین' },
  url: { roman: 'khatarnak URL', en: 'dangerous URL', ur: 'خطرناک URL' },
  dns: { roman: 'DNS signal', en: 'DNS signal', ur: 'DNS اشارہ' },
  correlation: { roman: 'kai اشارے', en: 'correlation', ur: 'متعدد اشارے' },
};

export const HEADLINES: Record<Verdict, LocalizedText> = {
  SAFE: {
    roman: 'Safe lag raha hai',
    en: 'Looks safe',
    ur: 'محفوظ لگ رہا ہے',
  },
  SUSPICIOUS: {
    roman: 'Shak hai — ehtiyat karein',
    en: 'Suspicious — be careful',
    ur: 'مشکوک — احتیاط کریں',
  },
  DANGEROUS: {
    roman: 'Khatarnaak trap lagta hai',
    en: 'Dangerous trap likely',
    ur: 'خطرناک جال لگتا ہے',
  },
};

export const ADVICE: Record<Verdict, LocalizedText> = {
  SAFE: {
    roman:
      'Is check mein trap nahi mila, phir bhi anjaan link par click na karein. OTP, PIN ya CNIC kabhi share na karein. Kisi bhi contact ko apne bank ya telecom company ki official website par verify karein aur fraud ki shikayat bank ya telco ko karein.',
    en: "This check found no trap, but still do not click unknown links. Never share your OTP, PIN or CNIC. Verify any contact on your bank or telecom company's official website, and report fraud to your bank or telco.",
    ur: 'اس چیک میں کوئی جال نہیں ملا، پھر بھی انجان لنک پر کلک نہ کریں۔ OTP، PIN یا شناختی کارڈ کبھی شیئر نہ کریں۔ کسی بھی رابطے کی اپنے بینک یا ٹیلی کام کمپنی کی آفیشل ویب سائٹ پر تصدیق کریں اور فراڈ کی شکایت بینک یا ٹیلی کام کمپنی کو کریں۔',
  },
  SUSPICIOUS: {
    roman:
      'Is link par click na karein aur koi paise na bhejein. OTP, PIN ya CNIC kabhi share na karein. Apne bank ya telecom company ko report karein aur unke official website par diye gaye contact se baat karein.',
    en: 'Do not click this link or send money. Never share your OTP, PIN or CNIC. Report it to your bank or telecom company, and verify contact details on their official website.',
    ur: 'اس لنک پر کلک نہ کریں اور نہ ہی پیسے بھیجیں۔ OTP، PIN یا شناختی کارڈ کبھی شیئر نہ کریں۔ اپنے بینک یا ٹیلی کام کمپنی کو رپورٹ کریں اور ان کی آفیشل ویب سائٹ پر دیے گئے رابطے سے بات کریں۔',
  },
  DANGEROUS: {
    roman:
      'Link par click na karein. OTP, PIN ya CNIC kabhi share na karein. Apne bank ya telecom company ko report karein aur unke official website par diye gaye contact se baat karein.',
    en: 'Do not click the link. Never share your OTP, PIN or CNIC. Report it to your bank or telecom company, and verify contact details on their official website.',
    ur: 'لنک پر کلک نہ کریں۔ OTP، PIN یا شناختی کارڈ کبھی شیئر نہ کریں۔ اپنے بینک یا ٹیلی کام کمپنی کو رپورٹ کریں اور ان کی آفیشل ویب سائٹ پر دیے گئے رابطے سے بات کریں۔',
  },
};

export const PRIVACY_NOTE =
  'Your text is analyzed in your browser. Only domain names are sent to public DNS resolvers (and to our RDAP proxy for domain age).';

export const PITCH =
  'Pakistanis get fake JazzCash, Easypaisa, bank and NADRA messages every day. Paste it, and MHZALY tells you in 10 seconds if it is a trap, and why.';

export const CATEGORY_COLORS: Record<
  'brand' | 'lure' | 'shortener' | 'domain' | 'url' | 'dns' | 'correlation' | 'observation',
  string
> = {
  brand: '#00F0FF',
  lure: '#F59E0B',
  shortener: '#A78BFA',
  domain: '#60A5FA',
  url: '#F472B6',
  dns: '#34D399',
  correlation: '#FB923C',
  observation: '#64748B',
};
