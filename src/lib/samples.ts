export interface SampleInput {
  id: string;
  /** Short chip label. The chip always carries a "Sample" badge. */
  label: string;
  /** What the user should expect, for the accessible label only. */
  hint: string;
  input: string;
}

/**
 * Sample inputs are just that — inputs. They are never rendered as precomputed
 * results; tapping one runs the same real pipeline as a pasted message.
 */
export const SAMPLE_INPUTS: SampleInput[] = [
  {
    id: 'fake-jazzcash',
    label: 'Fake JazzCash link',
    hint: 'A lookalike domain, checked by the real rules and live DNS',
    input: 'http://jazzcash-secure-verify.xyz/login',
  },
  {
    id: 'cnic-sim-lure',
    label: 'CNIC + SIM lure SMS',
    hint: 'Roman Urdu urgency, CNIC and OTP request',
    input:
      'Mubarak ho! Aap ka SIM block hone wala hai. Turant CNIC verify karein aur OTP bhejein: http://easypaisa-verify.xyz/sim-block',
  },
  {
    id: 'safe-official',
    label: 'Safe official link',
    hint: 'The real JazzCash official domain',
    input: 'https://www.jazzcash.com.pk/',
  },
];
