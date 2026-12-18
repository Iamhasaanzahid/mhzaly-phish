import type { AnalyzeOptions } from './analyze';
import type { DnsDomainResult, RdapResult } from './types';

/**
 * "Show me a trap" scripted demo. No network is used: DNS and RDAP results
 * are scripted and every finding/result is labelled SIMULATED by analyzeInput.
 */
export const DEMO_INPUT =
  'Aap ka SIM block ho jayega. Abhi CNIC verify karein: http://jazzcash-verify-now.example/login';

const simulatedNxdomain = (domain: string): DnsDomainResult => {
  const record = { status: 'nxdomain' as const, answers: [], provider: 'cloudflare' as const };
  return { domain, a: record, mx: record, txt: record, dmarc: record };
};

const simulatedRdap = async (domain: string): Promise<RdapResult> => ({
  domain,
  status: 'not_available',
  error: 'Simulated demo: RDAP not queried',
});

/** Options that make the demo fully deterministic and offline. */
export const DEMO_OPTIONS: AnalyzeOptions = {
  simulated: true,
  lookupDomain: async (domain) => simulatedNxdomain(domain),
  lookupRdap: simulatedRdap,
};
