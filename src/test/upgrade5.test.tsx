import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ShareModal } from '../components/ShareModal';
import { analyzeInput } from '../lib/analyze';
import { getUi } from '../lib/i18n';
import { buildForwardText } from '../lib/shareCard';
import type { AnalysisResult } from '../lib/types';
import indexHtmlSource from '../../index.html?raw';
import appSource from '../App.tsx?raw';
import checkerSource from '../components/Checker.tsx?raw';
import { mockOptions, nxdomainDns } from './helpers';

const componentSources = import.meta.glob('../components/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const indexCssSource = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
const trapDomain = 'jazzcash-verify-now.example';

async function trapResult(): Promise<AnalysisResult> {
  return analyzeInput(
    `Turant verify karein: http://${trapDomain}/login`,
    mockOptions({ dns: { [trapDomain]: nxdomainDns(trapDomain) } }),
  );
}

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', {
    value,
    configurable: true,
  });
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  Reflect.deleteProperty(navigator, 'clipboard');
  Reflect.deleteProperty(navigator, 'share');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Upgrade 5: first-impression polish', () => {
  it('shows the exact empty-state value strip until text is entered', () => {
    render(<App />);
    expect(
      screen.getByText('Link, SMS ya domain paste karein. 10 second mein jawab.'),
    ).toBeInTheDocument();
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    fireEvent.change(textarea, { target: { value: 'Kal milte hain, chai pe' } });
    expect(
      screen.queryByText('Link, SMS ya domain paste karein. 10 second mein jawab.'),
    ).not.toBeInTheDocument();
  });

  it('pastes from the clipboard and explains denied or empty clipboard gracefully', async () => {
    const ui = getUi('roman');
    const readText = vi.fn(async () => 'https://www.google.com');
    setClipboard({ readText });
    const { unmount } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: ui.pasteClipboard }));
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    await waitFor(() => expect(textarea).toHaveValue('https://www.google.com'));
    expect(readText).toHaveBeenCalledTimes(1);
    unmount();

    setClipboard({ readText: vi.fn(async () => Promise.reject(new Error('NotAllowedError'))) });
    const denied = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: ui.pasteClipboard }));
    expect(await screen.findByText(ui.pasteDenied)).toBeInTheDocument();
    expect(denied.getByLabelText(/Paste a suspicious/i)).toHaveValue('');
    denied.unmount();

    setClipboard({ readText: vi.fn(async () => '   ') });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: ui.pasteClipboard }));
    expect(await screen.findByText(ui.pasteEmpty)).toBeInTheDocument();
  });

  it('scrolls the verdict card into view and moves focus to it after a check', async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      value: scrollIntoView,
      configurable: true,
      writable: true,
    });
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    );

    render(<App />);
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    fireEvent.change(textarea, { target: { value: 'Kal milte hain, chai pe' } });
    fireEvent.click(screen.getByRole('button', { name: /^Check karein$/ }));

    const status = await screen.findByRole('status');
    const card = status.parentElement as HTMLElement;
    expect(card).toHaveAttribute('tabindex', '-1');
    expect(card).toHaveClass('verdict-reveal');
    await waitFor(() => expect(document.activeElement).toBe(card));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('uses instant scrolling when reduced motion is requested', async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      value: scrollIntoView,
      configurable: true,
      writable: true,
    });
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: query.includes('prefers-reduced-motion') })),
    );
    render(<App />);
    const textarea = screen.getByLabelText(/Paste a suspicious/i);
    fireEvent.change(textarea, { target: { value: 'Kal milte hain, chai pe' } });
    fireEvent.click(screen.getByRole('button', { name: /^Check karein$/ }));
    await screen.findByRole('status');
    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' }),
    );
  });

  it('builds a defanged Roman Urdu "Forward to family" text with verdict and site URL', async () => {
    const result = await trapResult();
    expect(result.verdict).toBe('DANGEROUS');
    const text = buildForwardText(result);
    expect(text).toContain(`MHZALY check: DANGEROUS (${result.score}/100).`);
    expect(text).toContain(result.advice.roman);
    expect(text).toContain('Indicators (defanged):');
    expect(text).toContain('jazzcash-verify-now[.]example');
    expect(text).toContain('Khud check karein: https://mhzaly-phish.pages.dev');
    expect(text).not.toContain(`http://${trapDomain}`);
    expect(text).not.toContain(trapDomain);
  });

  it('wires the "Forward to family" button to native share or the clipboard fallback', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const result = await trapResult();
    const ui = getUi('roman');
    const expected = buildForwardText(result);
    const onClose = vi.fn();

    const share = vi.fn(async (_data: ShareData) => undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    const { unmount } = render(
      <ShareModal result={result} lang="roman" ui={ui} onClose={onClose} />,
    );
    const forward = await screen.findByRole('button', { name: /Forward to family/i });
    fireEvent.click(forward);
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({ title: 'MHZALY verdict', text: expected }),
    );
    unmount();

    Reflect.deleteProperty(navigator, 'share');
    const writeText = vi.fn(async (_text: string) => undefined);
    setClipboard({ writeText });
    render(<ShareModal result={result} lang="roman" ui={ui} onClose={onClose} />);
    fireEvent.click(await screen.findByRole('button', { name: /Forward to family/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expected));
    expect(await screen.findByText(ui.forwardCopied)).toBeInTheDocument();
  });

  it('keeps 360px keyboard handling and reduced-motion reveal in markup and CSS', () => {
    expect(indexHtmlSource).toContain('interactive-widget=resizes-visual');
    expect(indexCssSource).toMatch(/min-height:\s*100svh/);
    expect(indexCssSource).toMatch(/@keyframes verdict-reveal/);
    expect(indexCssSource).toMatch(/animation:\s*verdict-reveal 200ms ease-out both/);
    expect(indexCssSource).toMatch(/\.verdict-reveal\s*\{\s*animation:\s*none !important;/);
    expect(indexCssSource).not.toMatch(/min-height:\s*100dvh/);
    expect(appSource).toContain('min-h-svh');
  });

  it('keeps every small label and the placeholder at AA contrast', () => {

    const rgb = (hex: string): [number, number, number] => {
      const value = hex.replace('#', '');
      return [
        parseInt(value.slice(0, 2), 16),
        parseInt(value.slice(2, 4), 16),
        parseInt(value.slice(4, 6), 16),
      ];
    };
    const luminance = (hex: string): number => {
      const channels = rgb(hex).map((channel) => {
        const s = channel / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const contrast = (a: string, b: string): number => {
      const la = luminance(a);
      const lb = luminance(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };

    const ink = '#05080F';
    const card = '#0B111E';
    const pairs: [string, string, string][] = [
      ['muted', '#8194AD', card],
      ['mist', '#9FB1C8', card],
      ['accent', '#00F0FF', card],
      ['safe', '#10B981', card],
      ['suspicious', '#F59E0B', card],
      ['dangerous', '#EF4444', card],
      ['sim', '#A78BFA', card],
      ['muted on ink', '#8194AD', ink],
      ['placeholder', '#7D90A8', ink],
    ];
    for (const [name, fg, bg] of pairs) {
      expect(contrast(fg, bg), `${name} contrast`).toBeGreaterThanOrEqual(4.5);
    }
    expect(indexCssSource).toMatch(/textarea::placeholder\s*\{\s*color:\s*#7d90a8/i);
    expect(checkerSource).toContain('placeholder:text-muted');
    expect(checkerSource).not.toContain('placeholder:text-muted/70');

    expect(Object.keys(componentSources).length).toBeGreaterThan(5);
    for (const [file, source] of Object.entries(componentSources)) {
      expect(source, `${file} low-opacity text color`).not.toMatch(
        /text-(?:muted|mist|accent|safe|suspicious|dangerous|sim)\/\d+/,
      );
    }
  });
});
