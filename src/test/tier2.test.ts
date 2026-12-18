import { describe, expect, it, vi } from 'vitest';
import { analyzeInput } from '../lib/analyze';
import { defangIndicator, defangIndicators, defangScheme, defangText } from '../lib/defang';
import { addHistoryEntry, clearHistory, HISTORY_LIMIT, loadHistory, makeHistoryPreview, saveHistory } from '../lib/history';
import {
  LANGUAGE_KEY,
  getUi,
  loadLanguage,
  localized,
  saveLanguage,
  secondaryLocalized,
} from '../lib/i18n';
import {
  SHARE_CARD_HEIGHT,
  SHARE_CARD_INNER_WIDTH,
  SHARE_CARD_WIDTH,
  buildShareText,
  drawShareCard,
  layoutShareCard,
  wrapLines,
} from '../lib/shareCard';
import type { AnalysisResult } from '../lib/types';
import type { StorageLike } from '../lib/storage';
import { mockOptions, nxdomainDns } from './helpers';

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

interface TextCall {
  text: string;
  x: number;
  y: number;
  font: string;
  fillStyle: string;
  align: string;
  dir: string;
}

function createMockCtx(): { ctx: CanvasRenderingContext2D; calls: TextCall[]; rects: number[][] } {
  const calls: TextCall[] = [];
  const rects: number[][] = [];
  const state = { font: '16px sans-serif', fillStyle: '#000000', textAlign: 'left', direction: 'ltr' };
  const stack: typeof state[] = [];
  const ctx: Record<string, unknown> = {
    measureText: (text: string) => {
      const match = /(\d+(?:\.\d+)?)px/.exec(state.font);
      const size = match ? Number(match[1]) : 16;
      return { width: text.length * size * 0.58 };
    },
    fillText: (text: string, x: number, y: number) => {
      calls.push({
        text,
        x,
        y,
        font: state.font,
        fillStyle: state.fillStyle,
        align: state.textAlign,
        dir: state.direction,
      });
    },
    save: () => stack.push({ ...state }),
    restore: () => {
      const previous = stack.pop();
      if (previous) Object.assign(state, previous);
    },
    clearRect: vi.fn(),
    fillRect: (...args: number[]) => {
      rects.push(args);
    },
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
  };
  for (const key of ['font', 'fillStyle', 'textAlign', 'direction'] as const) {
    Object.defineProperty(ctx, key, {
      get: () => state[key],
      set: (value: string) => {
        state[key] = value;
      },
    });
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, rects };
}

async function trapResult(): Promise<AnalysisResult> {
  const domain = 'jazzcash-verify-now.example';
  return analyzeInput(
    'Aap ka SIM block ho jayega. Abhi CNIC verify karein: http://jazzcash-verify-now.example/login',
    mockOptions({ dns: { [domain]: nxdomainDns(domain) } }),
  );
}

describe('defanging', () => {
  it('defangs schemes, domains, IPv4 and IPv6 but leaves plain words alone', () => {
    expect(defangScheme('https://')).toBe('hxxps[:]//');
    expect(defangScheme('http://')).toBe('hxxp[:]//');
    expect(defangText('Visit https://evil.example/login now')).toBe(
      'Visit hxxps[:]//evil[.]example/login now',
    );
    expect(defangText('http://user:pass@192.0.2.10/login')).toBe(
      'hxxp[:]//user:pass@192[.]0[.]2[.]10/login',
    );
    expect(defangText('Kal milte hain, chai pe')).toBe('Kal milte hain, chai pe');
    expect(defangText('IPv6 2001:db8::1')).toContain('[:]');
    expect(defangText('')).toBe('');
  });

  it('keeps phone numbers and CNICs readable and defangs indicators', () => {
    expect(defangIndicator({ type: 'phone', value: '0300-1234567' })).toBe('0300-1234567');
    expect(defangIndicator({ type: 'cnic', value: '35202-1234567-1' })).toBe('35202-1234567-1');
    expect(defangIndicator({ type: 'url', value: 'http://evil.example/a' })).toBe(
      'hxxp[:]//evil[.]example/a',
    );
    expect(
      defangIndicators([
        { type: 'domain', value: 'evil.example' },
        { type: 'phone', value: '03001234567' },
      ]),
    ).toBe('evil[.]example\n03001234567');
  });
});

describe('history storage', () => {
  it('caps at 50, dedupes by text, caps text/preview and clears', async () => {
    const storage = memoryStorage();
    const base = await analyzeInput('https://www.google.com', mockOptions());
    let entries: ReturnType<typeof loadHistory> = [];
    for (let index = 0; index < HISTORY_LIMIT + 5; index += 1) {
      entries = addHistoryEntry(
        entries,
        { ...base, id: `id-${index}`, text: `Message ${index} https://www.google.com` },
        storage,
      );
    }
    expect(entries).toHaveLength(HISTORY_LIMIT);
    expect(entries[0]?.id).toBe(`id-${HISTORY_LIMIT + 4}`);
    expect(loadHistory(storage)).toHaveLength(HISTORY_LIMIT);

    // Re-checking an existing text moves it to the front without duplicating.
    entries = addHistoryEntry(entries, { ...base, id: 'again', text: 'Message 20 https://www.google.com' }, storage);
    expect(entries).toHaveLength(HISTORY_LIMIT);
    expect(entries[0]?.id).toBe('again');
    expect(entries.filter((entry) => entry.text === 'Message 20 https://www.google.com')).toHaveLength(1);

    const longText = 'x'.repeat(900);
    const capped = addHistoryEntry([], { ...base, id: 'long', text: longText }, storage);
    expect(capped[0]?.text).toHaveLength(600);
    expect(capped[0]?.preview.length).toBeLessThanOrEqual(120);

    expect(makeHistoryPreview('a '.repeat(200)).length).toBeLessThanOrEqual(120);
    expect(clearHistory(storage)).toEqual([]);
    expect(loadHistory(storage)).toEqual([]);
  });

  it('ignores corrupt storage and writes round-trip', async () => {
    const storage = memoryStorage();
    storage.setItem('mhzaly.history.v1', '{not json');
    expect(loadHistory(storage)).toEqual([]);
    const base = await analyzeInput('hello', mockOptions());
    const entries = addHistoryEntry([], base, storage);
    expect(saveHistory(entries, storage)).toBe(true);
    expect(loadHistory(storage)[0]?.verdict).toBe('SAFE');
  });
});

describe('i18n', () => {
  it('localizes primary and secondary text and persists the language choice', () => {
    const text = { roman: 'Roman', en: 'English', ur: 'اردو' };
    expect(localized(text, 'roman')).toBe('Roman');
    expect(localized(text, 'urdu')).toBe('اردو');
    expect(localized(text, 'english')).toBe('English');
    expect(secondaryLocalized(text, 'roman')).toEqual({ text: 'English', lang: 'english' });
    expect(secondaryLocalized(text, 'urdu')).toEqual({ text: 'English', lang: 'english' });
    expect(secondaryLocalized(text, 'english')).toEqual({ text: 'Roman', lang: 'roman' });

    window.localStorage.removeItem(LANGUAGE_KEY);
    expect(loadLanguage()).toBe('roman');
    saveLanguage('urdu');
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('urdu');
    expect(loadLanguage()).toBe('urdu');
    window.localStorage.removeItem(LANGUAGE_KEY);
  });

  it('carries the exact default UI copy', () => {
    const ui = getUi('roman');
    expect(ui.placeholder).toBe('Yahan shak wala SMS, WhatsApp message, link ya domain paste karein');
    expect(ui.checkButton).toBe('Check karein');
    expect(ui.checkingButton).toBe('Check ho raha hai...');
    expect(ui.clearInput).toBe('Text saaf karein');
    expect(ui.tooLongError).toBe('Text 8000 huroof se zyada hai, chhota karein');
    expect(ui.emptyError).toBe('Pehle kuch paste karein');
    expect(ui.safeGuarantee).toBe(
      'Yeh guarantee nahi hai. Phir bhi OTP, PIN ya CNIC kisi ko na dein.',
    );
    expect(ui.footerNote).toContain('Heuristic checker, not a guarantee');
    expect(ui.builtFor).toBe('Built for Banao Express');
  });
});

describe('share card', () => {
  it('wraps words and hard-breaks long unbroken tokens without overflow', () => {
    const { ctx } = createMockCtx();
    ctx.font = '600 44px "Space Grotesk"';
    const maxWidth = 884;
    const longToken = `https://evil.example/${'a'.repeat(260)}`;
    const lines = wrapLines(ctx, `Warning ${longToken} end`, maxWidth, 3);
    expect(lines).toHaveLength(3);
    expect(lines[lines.length - 1]?.endsWith('…')).toBe(true);
    for (const line of lines) {
      expect(ctx.measureText(line).width).toBeLessThanOrEqual(maxWidth + 0.001);
    }
  });

  it('builds defanged share text with the exact footer', async () => {
    const result = await trapResult();
    const text = buildShareText(result, 'roman');
    expect(text).toContain('Checked with MHZALY · mhzaly-phish.pages.dev');
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).toContain('hxxp[:]//');
    expect(text).toContain('[.]');
    expect(text).not.toContain('jazzcash-verify-now.example');
  });

  it('draws 1080×1350 at 96px verdict and 44px reasons, up to 2 reasons, with exact footer', async () => {
    const result = await trapResult();
    expect(result.reasons.length).toBe(3);
    const { ctx, calls, rects } = createMockCtx();
    drawShareCard(ctx, result, 'roman');
    const layout = layoutShareCard(ctx, result, 'roman');

    expect(SHARE_CARD_WIDTH).toBe(1080);
    expect(SHARE_CARD_HEIGHT).toBe(1350);
    expect(layout.reasons).toHaveLength(2);
    expect(rects.some((rect) => rect[0] === 0 && rect[1] === 0 && rect[2] === 1080 && rect[3] === 1350)).toBe(true);

    // Top verdict color band (#EF4444 for DANGEROUS).
    expect(rects.some((rect) => rect[0] === 0 && rect[1] === 0 && rect[2] === 1080 && rect[3] === 18)).toBe(true);

    expect(calls.some((call) => call.text === 'DANGEROUS' && /96px/.test(call.font))).toBe(true);
    expect(calls.some((call) => call.text === 'DANGEROUS' && call.fillStyle === '#EF4444')).toBe(true);
    expect(calls.some((call) => /44px/.test(call.font) && call.text.includes('jazzcash jaisa'))).toBe(true);
    expect(calls.some((call) => call.text === 'Checked with MHZALY')).toBe(true);
    expect(calls.some((call) => call.text === 'mhzaly-phish.pages.dev')).toBe(true);

    // Only the first 2 reasons are drawn on the card.
    expect(calls.some((call) => /44px/.test(call.font) && call.text.includes('internet par maujood'))).toBe(false);

    // Reasons are defanged: no raw domain dot survives in 44px lines.
    const reasonLines = calls.filter((call) => /44px/.test(call.font)).map((call) => call.text);
    expect(reasonLines.length).toBeGreaterThan(0);
    expect(reasonLines.join(' ')).not.toContain('jazzcash-verify-now.example');
    expect(reasonLines.join(' ')).toContain('jazzcash-verify-now[.]example');
  });

  it('long reasons never overflow horizontally or collide with the footer', async () => {
    const base = await trapResult();
    const longToken = `https://evil.example/${'z'.repeat(400)}`;
    const longText = `Bohot lamba reason ${longToken} ${'aur mazeed alfaz '.repeat(40)}`;
    const result: AnalysisResult = {
      ...base,
      reasons: base.reasons.slice(0, 2).map((reason) => ({
        ...reason,
        text: { roman: longText, en: longText, ur: `بہت لمبا پیغام ${'الف '.repeat(60)}` },
      })),
    };

    for (const lang of ['roman', 'urdu'] as const) {
      const { ctx, calls } = createMockCtx();
      const layout = layoutShareCard(ctx, result, lang);
      expect(layout.reasons).toHaveLength(2);
      let previousBottom = 0;
      for (const reason of layout.reasons) {
        expect(reason.lines.length).toBeLessThanOrEqual(3);
        expect(reason.y).toBeGreaterThanOrEqual(previousBottom);
        expect(reason.height).toBeGreaterThan(0);
        expect(reason.lastBaseline).toBeLessThan(layout.footerDividerY - 30);
        expect(reason.lastBaseline + 24).toBeLessThan(layout.adviceFirstBaseline - 20);
        expect(reason.y + reason.height).toBeLessThan(layout.adviceFirstBaseline - 20);
        previousBottom = reason.y + reason.height + 16;
        const font = lang === 'urdu' ? '500 44px "Noto Nastaliq Urdu"' : '600 44px "Space Grotesk"';
        ctx.font = font;
        for (const line of reason.lines) {
          expect(ctx.measureText(line).width).toBeLessThanOrEqual(SHARE_CARD_INNER_WIDTH - 52 + 0.001);
          const lineWidth = ctx.measureText(line).width;
          if (lang === 'urdu') {
            const leftEdge = reason.x + reason.width - 26 - lineWidth;
            expect(leftEdge).toBeGreaterThanOrEqual(0);
          } else {
            expect(reason.x + 26 + lineWidth).toBeLessThanOrEqual(SHARE_CARD_WIDTH);
          }
        }
      }
      drawShareCard(ctx, result, lang);
      const reasonCalls = calls.filter((call) => /44px/.test(call.font));
      expect(reasonCalls.length).toBeGreaterThan(0);
      for (const call of reasonCalls) {
        expect(call.y).toBeLessThan(layout.footerDividerY);
      }
    }
  });
});
