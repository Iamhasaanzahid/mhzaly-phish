import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { EvidencePanel } from '../components/EvidencePanel';
import { analyzeInput } from '../lib/analyze';
import { dohQuery } from '../lib/dns';
import { getUi } from '../lib/i18n';
import { isBrowserOffline } from '../lib/offline';
import { registerServiceWorker } from '../lib/pwa';
import { lookupRdap } from '../lib/rdap';

function setOffline(offline: boolean) {
  Object.defineProperty(navigator, 'onLine', {
    value: !offline,
    configurable: true,
  });
}

function jsonResponse(payload: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => payload,
  } as Response;
}

afterEach(() => {
  cleanup();
  setOffline(false);
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('Upgrade 4: PWA / offline', () => {
  it('dohQuery and lookupRdap return honest unavailable offline without calling fetch', async () => {
    setOffline(true);
    expect(isBrowserOffline()).toBe(true);
    const fetcher = vi.fn(async () => jsonResponse({ Status: 0 }));

    const dns = await dohQuery('jazzcash-verify.example', 'A', { fetcher: fetcher as typeof fetch });
    expect(dns.status).toBe('unavailable');
    expect(dns.answers).toEqual([]);
    expect(dns.error).toMatch(/offline/i);
    expect(dns.error).toMatch(/check unavailable/i);

    const rdap = await lookupRdap('jazzcash-verify.example', { fetcher: fetcher as typeof fetch });
    expect(rdap.status).toBe('unavailable');
    expect(rdap.error).toMatch(/offline/i);
    expect(rdap.error).toMatch(/check unavailable/i);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('offline analysis still runs local rules and shows check unavailable for DNS/RDAP', async () => {
    setOffline(true);
    const fetchMock = vi.fn(async () => {
      throw new Error('offline: network must not be called');
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await analyzeInput(
      'Turant verify karein: http://jazzcash-verify-now.example/login',
    );
    const ruleIds = result.findings.map((finding) => finding.ruleId);
    expect(ruleIds).toContain('PK-001');
    expect(ruleIds).toContain('PK-002');
    expect(ruleIds).toContain('DNS-ERR');
    expect(ruleIds).not.toContain('DNS-001');
    expect(ruleIds).not.toContain('DOM-005');
    expect(result.verdict).toBe('DANGEROUS');
    expect(result.dns[0]?.a.status).toBe('unavailable');
    expect(result.dns[0]?.a.error).toContain('check unavailable');
    expect(result.rdap[0]?.status).toBe('unavailable');
    expect(result.rdap[0]?.error).toContain('check unavailable');
    expect(fetchMock).not.toHaveBeenCalled();

    const ui = getUi('roman');
    render(<EvidencePanel result={result} lang="roman" ui={ui} />);
    expect(screen.getByText('RDAP · domain age')).toBeInTheDocument();
    expect(screen.getAllByText('Check unavailable').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Offline — check unavailable/).length).toBeGreaterThanOrEqual(2);
  });

  it('registers /sw.js and offers the update toast only when an older worker exists', async () => {
    class FakeWorker extends EventTarget {
      state = 'installing';
    }
    class FakeRegistration extends EventTarget {
      installing: FakeWorker | null = null;
      waiting: FakeWorker | null = null;
      update = vi.fn(async () => undefined);
    }
    const registration = new FakeRegistration();
    const container = Object.assign(new EventTarget(), {
      controller: null as unknown,
      register: vi.fn(async () => registration),
    });

    const onUpdate = vi.fn();
    const cleanupFirst = registerServiceWorker(onUpdate, container);
    await waitFor(() =>
      expect(container.register).toHaveBeenCalledWith('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      }),
    );
    registration.installing = new FakeWorker();
    registration.dispatchEvent(new Event('updatefound'));
    registration.installing.state = 'installed';
    registration.installing.dispatchEvent(new Event('statechange'));
    expect(onUpdate).not.toHaveBeenCalled();
    cleanupFirst();

    // Now an older controller exists (the normal update case).
    registration.installing = null;
    registration.waiting = null;
    container.controller = {};
    Object.defineProperty(navigator, 'serviceWorker', {
      value: container,
      configurable: true,
    });
    render(<App />);
    await waitFor(() => expect(container.register).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Naya version available')).not.toBeInTheDocument();

    const worker = new FakeWorker();
    act(() => {
      registration.installing = worker;
      registration.dispatchEvent(new Event('updatefound'));
      worker.state = 'installed';
      worker.dispatchEvent(new Event('statechange'));
    });
    expect(await screen.findByText('Naya version available')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });
});
