import type { LocalizedText } from './types';

export interface SampleInput {
  id: string;
  /** Short chip label, localized. The chip always carries a "Sample" badge. */
  label: LocalizedText;
  /** What the user should expect, for the accessible label only. */
  hint: LocalizedText;
  input: string;
}

/**
 * Sample inputs are just that — inputs. They are never rendered as precomputed
 * results; tapping one runs the same real pipeline as a pasted message.
 */
export const SAMPLE_INPUTS: SampleInput[] = [
  {
    id: 'fake-jazzcash',
    label: {
      roman: 'Fake JazzCash link',
      en: 'Fake JazzCash link',
      ur: 'جعلی JazzCash لنک',
    },
    hint: {
      roman: 'Lookalike domain, checked by real rules and live DNS',
      en: 'A lookalike domain, checked by the real rules and live DNS',
      ur: 'نقل ڈومین، اصلی اصولوں اور لائیو DNS سے جانچا جاتا ہے',
    },
    input: 'Turant verify karein: http://jazzcash-verify-now.example/login',
  },
  {
    id: 'cnic-sim-lure',
    label: {
      roman: 'CNIC / SIM SMS',
      en: 'CNIC / SIM SMS',
      ur: 'CNIC / SIM پیغام',
    },
    hint: {
      roman: 'Roman Urdu urgency, CNIC and OTP request',
      en: 'Roman Urdu urgency, CNIC and OTP request',
      ur: 'رومن اردو میں فوری دباؤ، CNIC اور OTP کی درخواست',
    },
    input:
      'Mubarak ho! Aap ka SIM block hone wala hai. Turant CNIC verify karein aur OTP bhejein: http://easypaisa-verify-now.example/sim-block',
  },
  {
    id: 'safe-official',
    label: {
      roman: 'Safe link',
      en: 'Safe link',
      ur: 'محفوظ لنک',
    },
    hint: {
      roman: 'The real JazzCash official domain',
      en: 'The real JazzCash official domain',
      ur: 'اصل JazzCash سرکاری ڈومین',
    },
    input: 'https://www.jazzcash.com.pk/',
  },
];
