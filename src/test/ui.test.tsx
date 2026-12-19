import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ShareModal } from '../components/ShareModal';
import { analyzeInput } from '../lib/analyze';
import { getUi } from '../lib/i18n';
import { mockOptions, nxdomainDns } from './helpers';

function jsonResponse(payload: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => payload,
  } as Response;
}

function installFetchMock() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/rdap')) {
      return jsonResponse({ status: 'not_available' });
    }
    const parsed = new URL(url);
    const name = parsed.searchParams.get('name') ?? '';
    const type = parsed.searchParams.get('type') ?? 'A';
    if (name.endsWith('.example')) {
      return jsonResponse({ Status: 3 });
    }
    if (type === 'A') {
      return jsonResponse({ Status: 0, Answer: [{ data: '93.184.216.34', type: 1 }] });
    }
    if (type === 'MX') {
      return jsonResponse({ Status: 0, Answer: [{ data: '10 mail.example.net.', type: 15 }] });
    }
    if (name.startsWith('_dmarc.')) {
      return jsonResponse({ Status: 0, Answer: [{ data: '"v=DMARC1; p=reject"', type: 16 }] });
    }
    return jsonResponse({ Status: 0, Answer: [{ data: '"v=spf1 -all"', type: 16 }] });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.dir = 'ltr';
  document.documentElement.lang = 'en';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('checker UI', () => {
  it('shows the exact placeholder, 0 / 8000 counter, Sample chips and disabled button', () => {
    installFetchMock();
    render(<App />);
    expect(screen.getByText('MHZALY')).toBeInTheDocument();
    expect(screen.getAllByText('Phishing checker for Pakistan').length).toBeGreaterThan(0);
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    expect(textarea).toHaveAttribute(
      'placeholder',
      'Yahan shak wala SMS, WhatsApp message, link ya domain paste karein',
    );
    expect(document.getElementById('input-count')).toHaveTextContent('0 / 8000');
    expect(screen.getByRole('button', { name: /^Check karein$/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Sample\s+Fake JazzCash link/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sample\s+CNIC \/ SIM SMS/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sample\s+Safe link/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Text saaf karein' })).not.toBeInTheDocument();
  });

  it('enables the button when text exists and clear (x) resets the form and result', async () => {
    installFetchMock();
    render(<App />);
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    fireEvent.change(textarea, { target: { value: 'https://www.google.com' } });
    expect(document.getElementById('input-count')).toHaveTextContent('22 / 8000');
    const check = screen.getByRole('button', { name: /^Check karein$/ });
    expect(check).toBeEnabled();

    fireEvent.click(check);
    const status = await screen.findByRole('status');
    expect(within(status).getByText('SAFE')).toBeInTheDocument();
    expect(within(status).getByText('Koi bara shak wala nishan nahi mila')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Text saaf karein' }));
    expect(textarea).toHaveValue('');
    expect(document.getElementById('input-count')).toHaveTextContent('0 / 8000');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('blocks more than 8000 characters with the exact error and never runs analysis', async () => {
    const fetchMock = installFetchMock();
    render(<App />);
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    fireEvent.change(textarea, { target: { value: 'a'.repeat(8001) } });
    expect(document.getElementById('input-count')).toHaveTextContent('8001 / 8000');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Text 8000 huroof se zyada hai, chhota karein',
    );
    fireEvent.click(screen.getByRole('button', { name: /^Check karein$/ }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Text 8000 huroof se zyada hai, chhota karein',
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the empty error on Ctrl+Enter without typing', async () => {
    const fetchMock = installFetchMock();
    render(<App />);
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });
    expect(await screen.findByRole('alert')).toHaveTextContent('Pehle kuch paste karein');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('runs analysis on Ctrl/Cmd+Enter and renders exact SAFE copy', async () => {
    const fetchMock = installFetchMock();
    render(<App />);
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    fireEvent.change(textarea, { target: { value: 'https://www.google.com' } });
    fireEvent.keyDown(textarea, { key: 'Enter', metaKey: true });
    const status = await screen.findByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(within(status).getByText('Koi bara shak wala nishan nahi mila')).toBeInTheDocument();
    expect(
      within(status).getAllByText(
        'Yeh guarantee nahi hai. Phir bhi OTP, PIN ya CNIC kisi ko na dein.',
      ).length,
    ).toBeGreaterThan(0);
    expect(within(status).getByText('0')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalled();
  });

  it('opens the lazy evidence panel with ledger, DNS results and provenance colors', async () => {
    installFetchMock();
    render(<App />);
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    fireEvent.change(textarea, {
      target: { value: 'Turant verify karein: http://jazzcash-verify-now.example/login' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Check karein$/ }));
    const status = await screen.findByRole('status');
    expect(within(status).getByText('DANGEROUS')).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: /Show evidence/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await waitFor(() => expect(screen.getByText('War room · evidence')).toBeInTheDocument());
    expect(screen.getAllByText('Rule ledger').length).toBeGreaterThan(0);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getAllByText('RULE MATCH').length).toBeGreaterThan(0);
    expect(screen.getAllByText('LIVE SIGNAL').length).toBeGreaterThan(0);
    const livePill = screen.getAllByText('LIVE SIGNAL')[0];
    expect(livePill?.style.color).toBe('rgb(0, 240, 255)');
    const rulePill = screen.getAllByText('RULE MATCH')[0];
    expect(rulePill?.style.color).toBe('rgb(245, 158, 11)');
    expect(screen.getByText('DNS results · live DoH')).toBeInTheDocument();
    expect(screen.getAllByText('Extracted indicators').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Copy indicators/i })).toBeInTheDocument();
  });

  it('simulated trap demo labels findings and result SIMULATED in purple', async () => {
    installFetchMock();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Show me a trap/i }));
    const status = await screen.findByRole('status');
    expect(within(status).getByText('Simulated')).toBeInTheDocument();
    expect(within(status).getByText('Simulated')).toHaveStyle({ color: 'rgb(167, 139, 250)' });
    fireEvent.click(screen.getByRole('button', { name: /Show evidence/i }));
    await waitFor(() => expect(screen.getByText('War room · evidence')).toBeInTheDocument());
    expect(screen.getByText('0 live')).toBeInTheDocument();
    expect(screen.queryByText('LIVE SIGNAL')).not.toBeInTheDocument();
    const simulated = screen.getAllByText('SIMULATED');
    expect(simulated.length).toBeGreaterThan(0);
    expect(simulated[0]).toHaveStyle({ color: 'rgb(167, 139, 250)' });
  });

  it('switches to Urdu with RTL layout and persisted preference', async () => {
    installFetchMock();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'اردو' }));
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ur');
    expect(window.localStorage.getItem('mhzaly.lang.v1')).toBe('urdu');
    const textarea = screen.getByLabelText('مشکوک SMS، واٹس ایپ پیغام، لنک، ڈومین یا لاگ پیسٹ کریں');
    expect(textarea).toHaveAttribute('dir', 'auto');
    expect(screen.getAllByRole('button', { name: /^چیک کریں$/ }).length).toBeGreaterThan(0);
  });
});

function fakeCanvasContext() {
  const state = { font: '16px sans-serif', fillStyle: '#000', textAlign: 'left', direction: 'ltr' };
  const stack: typeof state[] = [];
  const noop = () => undefined;
  const ctx: Record<string, unknown> = {
    measureText: (text: string) => {
      const match = /(\d+(?:\.\d+)?)px/.exec(state.font);
      const size = match ? Number(match[1]) : 16;
      return { width: text.length * size * 0.55 };
    },
    save: () => stack.push({ ...state }),
    restore: () => {
      const prev = stack.pop();
      if (prev) Object.assign(state, prev);
    },
    clearRect: noop,
    fillRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    translate: noop,
    scale: noop,
    fillText: noop,
    createRadialGradient: () => ({ addColorStop: noop }),
  };
  for (const key of ['font', 'fillStyle', 'textAlign', 'direction'] as const) {
    Object.defineProperty(ctx, key, {
      get: () => state[key],
      set: (value: string) => {
        state[key] = value;
      },
    });
  }
  return ctx as unknown as CanvasRenderingContext2D;
}

describe('ShareModal', () => {
  it('renders the generated card image, copies defanged summary and falls back to PNG download', async () => {
    const ctx = fakeCanvasContext();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(ctx);
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((callback) => callback(new Blob(['png'], { type: 'image/png' })));
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:mock'),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: vi.fn(),
      configurable: true,
      writable: true,
    });
    const writeText = vi.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const domain = 'jazzcash-verify-now.example';
    const result = await analyzeInput(
      'Turant verify karein: http://jazzcash-verify-now.example/login',
      mockOptions({ dns: { [domain]: nxdomainDns(domain) } }),
    );
    const ui = getUi('roman');
    const onClose = vi.fn();
    render(<ShareModal result={result} lang="roman" ui={ui} onClose={onClose} />);

    const image = await screen.findByAltText(ui.shareCardAlt);
    expect(image).toHaveAttribute('width', '1080');
    expect(image).toHaveAttribute('height', '1350');

    fireEvent.click(screen.getByRole('button', { name: new RegExp(ui.shareNative, 'i') }));
    await waitFor(() => expect(anchorClick).toHaveBeenCalled());
    expect(await screen.findByText(ui.shareFallback)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: new RegExp(ui.copySummary, 'i') }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied).toContain('Checked with MHZALY');
    expect(copied).not.toMatch(/https?:\/\//);
    expect(copied).toContain('hxxp[:]//');
    expect(copied).not.toContain('jazzcash-verify-now.example');
    expect(await screen.findByText(ui.copied)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    getContext.mockRestore();
    toBlob.mockRestore();
    anchorClick.mockRestore();
    if (originalCreateObjectURL === undefined) {
      delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
    } else {
      URL.createObjectURL = originalCreateObjectURL;
    }
    if (originalRevokeObjectURL === undefined) {
      delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
    } else {
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });
});
