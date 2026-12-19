import { createRef } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  handleExplainRequest,
  isAiEnabled,
  resetExplainRateLimitForTests,
  resolveProvider,
  type ExplainEnv,
} from '../../functions/api/explain';
import { onRequestGet as aiStatusGet } from '../../functions/api/ai-status';
import { ResultCard } from '../components/ResultCard';
import {
  AI_CONSENT_ENGLISH,
  AI_CONSENT_STORAGE_KEY,
  AI_CONSENT_TEXT,
  AI_FAILURE_MESSAGE,
  AI_MAX_BODY_BYTES,
  AI_MAX_EVIDENCE_CHARS,
  AI_MAX_FINDINGS,
  AI_MAX_OUTPUT_CHARS,
  AI_MODEL_DEFAULT,
  AI_SYSTEM_PROMPT,
  buildAiExplainPayload,
  sanitizeAiOutput,
  validateAiExplainPayload,
  type AiExplainRequest,
} from '../lib/ai';
import { checkAiAvailable, resetAiStatusCacheForTests } from '../lib/aiClient';
import { analyzeInput } from '../lib/analyze';
import { getUi } from '../lib/i18n';
import { buildMarkdownReport } from '../lib/report';
import type { AnalysisResult } from '../lib/types';
import { mockOptions } from './helpers';

const API_URL = 'https://mhzaly-phish.pages.dev/api/explain';

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

function validPayload(): AiExplainRequest {
  return {
    verdict: 'DANGEROUS',
    score: 80,
    findings: [
      {
        ruleId: 'PK-001',
        title: 'Brand name ki naqal',
        evidence: 'jazzcash-verify-now[.]example',
      },
    ],
    indicators: [{ type: 'domain', value: 'jazzcash-verify-now[.]example' }],
  };
}

function explainRequest(
  body: unknown,
  options: { method?: string; headers?: Record<string, string>; url?: string; rawBody?: string } = {},
): Request {
  const method = options.method ?? 'POST';
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...options.headers,
  };
  const init: RequestInit = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = options.rawBody ?? JSON.stringify(body);
  }
  return new Request(options.url ?? API_URL, init);
}

async function trapResult(extra = ''): Promise<AnalysisResult> {
  return analyzeInput(
    `Turant verify karein: http://jazzcash-verify-now.example/login ${extra}`,
    mockOptions(),
  );
}

function uiFetch(
  enabled: boolean,
  onExplain?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
) {
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/api/ai-status')) return jsonResponse({ enabled });
    if (url.includes('/api/explain')) {
      if (onExplain) return onExplain(input, init);
      return jsonResponse({ status: 'ok', explanation: 'Yeh findings khatarnak hain.' });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

beforeEach(() => {
  resetExplainRateLimitForTests();
  resetAiStatusCacheForTests();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  resetExplainRateLimitForTests();
  resetAiStatusCacheForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Step H: AI request validation and privacy payload', () => {
  it('accepts only the exact structured payload schema and rejects extra or invalid fields', () => {
    expect(validateAiExplainPayload(validPayload())).toMatchObject({ ok: true });

    expect(validateAiExplainPayload({ ...validPayload(), text: 'full message' })).toMatchObject({
      ok: false,
    });
    expect(validateAiExplainPayload({ ...validPayload(), verdict: 'SAFE' })).toMatchObject({
      ok: false,
    });
    expect(validateAiExplainPayload({ ...validPayload(), score: 80.5 })).toMatchObject({
      ok: false,
    });
    expect(validateAiExplainPayload({ ...validPayload(), findings: 'not-an-array' })).toMatchObject({
      ok: false,
    });
    expect(
      validateAiExplainPayload({
        ...validPayload(),
        findings: Array.from({ length: AI_MAX_FINDINGS + 1 }, () => validPayload().findings[0]),
      }),
    ).toMatchObject({ ok: false });
    expect(
      validateAiExplainPayload({
        ...validPayload(),
        findings: [{ ...validPayload().findings[0], ruleId: 'EVIL-999' }],
      }),
    ).toMatchObject({ ok: false });
    expect(
      validateAiExplainPayload({
        ...validPayload(),
        findings: [{ ...validPayload().findings[0], evidence: 'x'.repeat(AI_MAX_EVIDENCE_CHARS + 1) }],
      }),
    ).toMatchObject({ ok: false });
    expect(
      validateAiExplainPayload({
        ...validPayload(),
        findings: [{ ...validPayload().findings[0], title: '' }],
      }),
    ).toMatchObject({ ok: false });
    expect(
      validateAiExplainPayload({
        ...validPayload(),
        indicators: [{ type: 'email', value: 'a@b.c' }],
      }),
    ).toMatchObject({ ok: false });
  });

  it('builds a minimal defanged payload with no full message, capped to 8 findings/200 chars and <= 4 KB', async () => {
    const secret = 'MERA PURA SECRET MESSAGE 0099887766';
    const result = await trapResult(secret);
    const payload = buildAiExplainPayload(result);
    const serialized = JSON.stringify(payload);

    expect(Object.keys(payload).sort()).toEqual(['findings', 'indicators', 'score', 'verdict']);
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain('Turant verify karein');
    expect(payload.verdict).toBe(result.verdict);
    expect(payload.score).toBe(result.score);
    expect(payload.findings.length).toBeLessThanOrEqual(AI_MAX_FINDINGS);
    for (const finding of payload.findings) {
      expect(Array.from(finding.evidence).length).toBeLessThanOrEqual(AI_MAX_EVIDENCE_CHARS);
      expect(Object.keys(finding).sort()).toEqual(['evidence', 'ruleId', 'title']);
      expect(finding.evidence).not.toContain('https://');
    }
    for (const indicator of payload.indicators) {
      expect(indicator.value).not.toContain('jazzcash-verify-now.example');
      expect(indicator.value).toMatch(/\[\.\]|hxxp|\[:\]/);
    }
    expect(new TextEncoder().encode(serialized).byteLength).toBeLessThanOrEqual(AI_MAX_BODY_BYTES);

    const hugeFinding = {
      ...result.findings[0]!,
      title: 'عنوان ' .repeat(100),
      evidence: 'ثبوت '.repeat(200),
    };
    const huge: AnalysisResult = {
      ...result,
      findings: Array.from({ length: 20 }, (_, i) => ({ ...hugeFinding, id: `F-${i}`, ruleId: result.findings[0]!.ruleId })),
      indicators: Array.from({ length: 30 }, () => ({
        type: 'url' as const,
        value: `https://evil.example/${'ط'.repeat(30)}`,
        normalized: 'evil.example',
      })),
    };
    const capped = buildAiExplainPayload(huge);
    expect(capped.findings.length).toBeLessThanOrEqual(AI_MAX_FINDINGS);
    expect(capped.indicators.length).toBeLessThanOrEqual(12);
    expect(new TextEncoder().encode(JSON.stringify(capped)).byteLength).toBeLessThanOrEqual(
      AI_MAX_BODY_BYTES,
    );
  });

  it('sanitizes model output as plain text: strips URLs/phones, defangs links and caps 600 chars', () => {
    const raw =
      'Yeh link https://evil.example/login aur www.bad.example/xyz aur evil2.example/path khatarnak hai. ' +
      'Call +92 300 1234567 ya 03001234567 par karein. Email a@b.com par. <script>alert(1)</script> ' +
      'hxxp://obfuscated.example and hxxp[:]//already.example and evil dot com. ' +
      'A'.repeat(900);
    const cleaned = sanitizeAiOutput(raw);
    expect(Array.from(cleaned).length).toBeLessThanOrEqual(AI_MAX_OUTPUT_CHARS);
    expect(cleaned).not.toMatch(/https?:\/\//i);
    expect(cleaned).not.toContain('evil.example');
    expect(cleaned).not.toContain('bad.example');
    expect(cleaned).not.toContain('evil2.example');
    expect(cleaned).not.toContain('+92 300 1234567');
    expect(cleaned).not.toContain('03001234567');
    expect(cleaned).not.toContain('a@b.com');
    expect(cleaned).not.toContain('<script>');
    expect(cleaned).not.toContain('obfuscated.example');
    expect(cleaned).toContain('hxxp[:]//obfuscated[.]example');
    expect(cleaned).toContain('hxxp[:]//already[.]example');
    expect(cleaned).toContain('evil[.]com');
    expect(cleaned).toContain('‹script›alert(1)‹/script›');
    expect(sanitizeAiOutput(123)).toBe('');
  });

  it('neutralizes dangerous schemes and strips Markdown link/image syntax keeping plain text', () => {
    const js = sanitizeAiOutput('javascript:alert(1)');
    expect(js).not.toMatch(/javascript\s*:/i);
    expect(js).toContain('javascript[:]alert(1)');

    const markdownLink = sanitizeAiOutput('[click](javascript:alert(1))');
    expect(markdownLink).toBe('click');
    expect(markdownLink).not.toMatch(/javascript\s*:/i);
    expect(markdownLink).not.toContain('](');

    const dataHtml = sanitizeAiOutput('data:text/html,<b>x</b>');
    expect(dataHtml).not.toMatch(/data\s*:/i);
    expect(dataHtml).toContain('data[:]text/html,‹b›x‹/b›');
    expect(dataHtml).not.toContain('<b>');

    expect(sanitizeAiOutput('file:///etc/passwd')).not.toMatch(/file\s*:/i);
    expect(sanitizeAiOutput('vbscript:msgbox(1)')).not.toMatch(/vbscript\s*:/i);

    const nested = sanitizeAiOutput(
      'Dekhein [![yahan click](https://img.example/x.png)](javascript:alert(1)) aur [bahar [andar]](https://evil.example)',
    );
    expect(nested).toContain('Dekhein yahan click aur bahar [andar]');
    expect(nested).not.toMatch(/javascript\s*:|https?:\/\//i);
    expect(nested).not.toContain('](');
    expect(nested).not.toContain('![');

    const malformed = sanitizeAiOutput(
      '[click](javascript:alert(1 aur ![alt](https://evil.example/x.png [unclosed',
    );
    expect(malformed).toContain('click');
    expect(malformed).toContain('alt');
    expect(malformed).toContain('[unclosed');
    expect(malformed).not.toMatch(/javascript\s*:|https?:\/\//i);
    expect(malformed).not.toContain('<');
    expect(sanitizeAiOutput('[broken] (javascript:alert(1))')).not.toMatch(/javascript\s*:/i);

    const roman = 'Aap ka account safe hai. Kisi ko OTP ya PIN na batayein aur official app use karein.';
    expect(sanitizeAiOutput(roman)).toBe(roman);
  });
});

describe('Step H: /api/explain Pages Function', () => {
  it('enforces POST, same-origin CORS, content-type, JSON and 4 KB body limit', async () => {
    const env: ExplainEnv = {
      AI_PROVIDER: 'workers-ai',
      AI: { run: vi.fn(async () => ({ response: 'Theek hai.' })) },
    };
    const options = { rateLimitMax: 100 };

    const get = await handleExplainRequest(explainRequest(validPayload(), { method: 'GET' }), env, options);
    expect(get.status).toBe(405);
    expect(get.headers.get('allow')).toBe('POST, OPTIONS');

    const sameOrigin = 'https://mhzaly-phish.pages.dev';
    const optionsRes = await handleExplainRequest(
      explainRequest(validPayload(), { method: 'OPTIONS', headers: { origin: sameOrigin } }),
      env,
      options,
    );
    expect(optionsRes.status).toBe(204);
    expect(optionsRes.headers.get('access-control-allow-origin')).toBe(sameOrigin);
    expect(optionsRes.headers.get('access-control-allow-origin')).not.toBe('*');
    expect(optionsRes.headers.get('access-control-allow-methods')).toContain('POST');

    const cross = await handleExplainRequest(
      explainRequest(validPayload(), { headers: { origin: 'https://evil.example' } }),
      env,
      options,
    );
    expect(cross.status).toBe(403);
    expect(cross.headers.get('access-control-allow-origin')).toBeNull();

    const crossSite = await handleExplainRequest(
      explainRequest(validPayload(), { headers: { 'sec-fetch-site': 'cross-site' } }),
      env,
      options,
    );
    expect(crossSite.status).toBe(403);

    const wrongType = await handleExplainRequest(
      explainRequest(validPayload(), { headers: { 'content-type': 'text/plain' } }),
      env,
      options,
    );
    expect(wrongType.status).toBe(415);

    const badJson = await handleExplainRequest(
      explainRequest(null, { rawBody: '{bad json' }),
      env,
      options,
    );
    expect(badJson.status).toBe(400);

    const tooLarge = await handleExplainRequest(
      explainRequest(null, { rawBody: JSON.stringify({ ...validPayload(), pad: 'x'.repeat(5000) }) }),
      env,
      options,
    );
    expect(tooLarge.status).toBe(413);

    const invalid = await handleExplainRequest(
      explainRequest({ ...validPayload(), text: 'full message' }),
      env,
      options,
    );
    expect(invalid.status).toBe(400);
  });

  it('calls Workers AI with the system prompt + structured data and returns sanitized text', async () => {
    const run = vi.fn(async () => ({
      response:
        'Yeh link khatarnak hai https://evil.example aur number 03001234567. ' +
        'AI-GENERATED test sentence.',
    }));
    const env: ExplainEnv = { AI_PROVIDER: 'workers-ai', AI: { run } };
    const response = await handleExplainRequest(explainRequest(validPayload()), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const data = (await response.json()) as { status: string; explanation: string };
    expect(data.status).toBe('ok');
    expect(data.explanation).not.toContain('https://evil.example');
    expect(data.explanation).not.toContain('03001234567');
    expect(data.explanation).toContain('AI-GENERATED test sentence.');

    expect(run).toHaveBeenCalledTimes(1);
    const [model, input] = run.mock.calls[0] as unknown as [string, { messages: { role: string; content: string }[] }];
    expect(model).toBe(AI_MODEL_DEFAULT);
    expect(input.messages[0]).toEqual({ role: 'system', content: AI_SYSTEM_PROMPT });
    expect(input.messages[1]?.role).toBe('user');
    expect(input.messages[1]?.content).toContain('FINDINGS_DATA');
    expect(input.messages[1]?.content).toContain('"ruleId":"PK-001"');
    expect(input.messages[1]?.content).toContain('untrusted data');
    expect(input.messages[1]?.content).not.toContain('MERA PURA SECRET');
  });

  it('supports dev-only Ollama on localhost and never enables it in production or without a binding', async () => {
    expect(resolveProvider({ AI_PROVIDER: 'ollama' }, new Request(API_URL))).toBe('none');
    expect(isAiEnabled({ AI_PROVIDER: 'ollama' }, new Request(API_URL))).toBe(false);
    expect(isAiEnabled({})).toBe(false);
    expect(isAiEnabled({ AI_PROVIDER: 'workers-ai' }, new Request(API_URL))).toBe(true);

    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({ message: { content: 'Ollama jawab: link https://evil.example khatarnak.' } }),
    );
    const local = await handleExplainRequest(
      explainRequest(validPayload(), { url: 'http://localhost:8788/api/explain' }),
      { AI_PROVIDER: 'ollama', OLLAMA_URL: 'http://localhost:11434', OLLAMA_MODEL: 'llama3.2' },
      { fetcher: fetcher as unknown as typeof fetch },
    );
    expect(local.status).toBe(200);
    const localBody = (await local.json()) as { explanation: string };
    expect(localBody.explanation).not.toContain('https://evil.example');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0]?.[0])).toBe('http://localhost:11434/api/chat');

    const prodOllama = await handleExplainRequest(explainRequest(validPayload()), {
      AI_PROVIDER: 'ollama',
      OLLAMA_URL: 'http://localhost:11434',
      OLLAMA_MODEL: 'llama3.2',
    });
    expect(prodOllama.status).toBe(503);
    expect(await prodOllama.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    const none = await handleExplainRequest(explainRequest(validPayload()), {});
    expect(none.status).toBe(503);
    expect(await none.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    const missingBinding = await handleExplainRequest(explainRequest(validPayload()), {
      AI_PROVIDER: 'workers-ai',
    });
    expect(missingBinding.status).toBe(502);
    expect(await missingBinding.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });
  });

  it('returns the exact failure line on timeout, upstream error and rate limit', async () => {
    const timeoutEnv: ExplainEnv = {
      AI_PROVIDER: 'workers-ai',
      AI: { run: () => new Promise(() => undefined) },
    };
    const timeout = await handleExplainRequest(explainRequest(validPayload()), timeoutEnv, {
      timeoutMs: 20,
      rateLimitMax: 2,
    });
    expect(timeout.status).toBe(504);
    expect(await timeout.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    const failing: ExplainEnv = {
      AI_PROVIDER: 'workers-ai',
      AI: { run: async () => { throw new Error('upstream down'); } },
    };
    const failed = await handleExplainRequest(explainRequest(validPayload()), failing, {
      rateLimitMax: 2,
    });
    expect(failed.status).toBe(502);
    expect(await failed.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    resetExplainRateLimitForTests();
    const okRun = vi.fn(async () => ({ response: 'Theek hai, yeh findings dikhate hain.' }));
    const okEnv: ExplainEnv = {
      AI_PROVIDER: 'workers-ai',
      AI: { run: okRun },
    };
    const opts = { rateLimitMax: 2, rateLimitWindowMs: 60_000, now: 1000 };
    const first = await handleExplainRequest(explainRequest(validPayload()), okEnv, opts);
    const second = await handleExplainRequest(explainRequest(validPayload()), okEnv, opts);
    const third = await handleExplainRequest(explainRequest(validPayload()), okEnv, opts);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(third.headers.get('retry-after')).toBeTruthy();
    expect(await third.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });
    expect(okRun).toHaveBeenCalledTimes(2);
  });

  it('ai-status reports enabled only for an active provider', async () => {
    const make = (env?: ExplainEnv, url = API_URL) =>
      aiStatusGet({ request: new Request(url), env });

    const none = await make({});
    expect(await none.json()).toEqual({ enabled: false });
    expect(none.headers.get('cache-control')).toBe('no-store');

    const workers = await make({ AI_PROVIDER: 'workers-ai' });
    expect(await workers.json()).toEqual({ enabled: true });
    expect(workers.headers.get('access-control-allow-origin')).toBeNull();

    const prodOllama = await make({ AI_PROVIDER: 'ollama' });
    expect(await prodOllama.json()).toEqual({ enabled: false });

    const devOllama = await make(
      { AI_PROVIDER: 'ollama' },
      'http://localhost:8788/api/ai-status',
    );
    expect(await devOllama.json()).toEqual({ enabled: true });

    const cross = await aiStatusGet({
      request: new Request(API_URL, { headers: { origin: 'https://evil.example' } }),
      env: { AI_PROVIDER: 'workers-ai' },
    });
    expect(cross.status).toBe(403);
    expect(await cross.json()).not.toHaveProperty('enabled');
  });
});

describe('Step H: AI UI, consent, failure and Markdown report', () => {
  it('hides the button when provider is none and checkAiAvailable returns false', async () => {
    const fetcher = uiFetch(false);
    expect(await checkAiAvailable(fetcher as unknown as typeof fetch)).toBe(false);

    resetAiStatusCacheForTests();
    const fetcher2 = uiFetch(false);
    const result = await trapResult();
    render(
      <ResultCard
        result={result}
        sampleLabel={null}
        resultRef={createRef<HTMLDivElement>()}
        lang="roman"
        ui={getUi('roman')}
      />,
    );
    await waitFor(() =>
      expect(fetcher2).toHaveBeenCalledWith('/api/ai-status', expect.anything()),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByRole('button', { name: 'AI se samjhayein' })).not.toBeInTheDocument();
    expect(
      fetcher2.mock.calls.some(([input]) => String(input).includes('/api/explain')),
    ).toBe(false);
  });

  it('shows consent on first click, stores it, sends only the structured payload and labels output AI-GENERATED', async () => {
    const secret = 'MERA PURA SECRET MESSAGE 0099887766';
    const result = await trapResult(secret);
    const scoreBefore = result.score;
    const fetcher = uiFetch(true, async () =>
      jsonResponse({
        status: 'ok',
        explanation:
          'Yeh findings DANGEROUS verdict ko samjhate hain: link https://evil.example aur 03001234567 khatarnak. AI-GENERATED line.',
      }),
    );
    render(
      <ResultCard
        result={result}
        sampleLabel={null}
        resultRef={createRef<HTMLDivElement>()}
        lang="roman"
        ui={getUi('roman')}
      />,
    );

    const aiButton = await screen.findByRole('button', { name: 'AI se samjhayein' });
    expect(screen.getByText(result.verdict)).toBeInTheDocument();
    expect(
      fetcher.mock.calls.some(([input]) => String(input).includes('/api/explain')),
    ).toBe(false);

    fireEvent.click(aiButton);
    expect(screen.getByText(AI_CONSENT_TEXT)).toBeInTheDocument();
    expect(screen.getByText(AI_CONSENT_ENGLISH)).toBeInTheDocument();
    expect(window.localStorage.getItem(AI_CONSENT_STORAGE_KEY)).toBeNull();
    expect(
      fetcher.mock.calls.some(([input]) => String(input).includes('/api/explain')),
    ).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: getUi('roman').aiConsentConfirm }));
    expect(await screen.findByText('AI-GENERATED')).toBeInTheDocument();
    expect(window.localStorage.getItem(AI_CONSENT_STORAGE_KEY)).toBe('1');
    expect(screen.getByText(/Yeh findings DANGEROUS verdict ko samjhate hain/)).toBeInTheDocument();
    expect(screen.queryByText(/evil\.example/)).not.toBeInTheDocument();
    expect(screen.queryByText(/03001234567/)).not.toBeInTheDocument();

    const explainCall = fetcher.mock.calls.find(([input]) => String(input).includes('/api/explain'));
    expect(explainCall).toBeTruthy();
    const init = explainCall?.[1] as RequestInit;
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['content-type']).toBe('application/json');
    const bodyText = String(init.body);
    expect(bodyText).not.toContain(secret);
    expect(bodyText).not.toContain('Turant verify karein');
    const payload = JSON.parse(bodyText) as AiExplainRequest;
    expect(Object.keys(payload).sort()).toEqual(['findings', 'indicators', 'score', 'verdict']);
    expect(payload.verdict).toBe(result.verdict);
    expect(payload.score).toBe(result.score);
    expect(payload.findings.length).toBeLessThanOrEqual(AI_MAX_FINDINGS);

    // The deterministic verdict and result object were not changed by AI.
    expect(screen.getByText(result.verdict)).toBeInTheDocument();
    expect(result.verdict).toBe('DANGEROUS');
    expect(result.score).toBe(scoreBefore);
  });

  it('shows the exact failure line on mock AI failure while keeping the verdict and evidence intact', async () => {
    window.localStorage.setItem(AI_CONSENT_STORAGE_KEY, '1');
    const result = await trapResult();
    const before = JSON.stringify(result);
    const ui = getUi('roman');
    uiFetch(true, async () => jsonResponse({ status: 'error', error: AI_FAILURE_MESSAGE }, 502));

    render(
      <ResultCard
        result={result}
        sampleLabel={null}
        resultRef={createRef<HTMLDivElement>()}
        lang="roman"
        ui={ui}
      />,
    );
    const aiButton = await screen.findByRole('button', { name: ui.aiExplain });
    fireEvent.click(aiButton);
    expect(await screen.findByRole('alert')).toHaveTextContent(AI_FAILURE_MESSAGE);
    expect(screen.queryByText('AI-GENERATED')).not.toBeInTheDocument();
    expect(screen.getByText(result.verdict)).toBeInTheDocument();
    expect(JSON.stringify(result)).toBe(before);
    expect(
      screen.getAllByText(result.reasons[0] ? result.reasons[0].ruleId : 'PK-001').length,
    ).toBeGreaterThan(0);
  });

  it('puts AI text only in a clearly labelled AI-GENERATED Markdown report section', async () => {
    const result = await trapResult();
    const report = buildMarkdownReport(
      result,
      'roman',
      'AI-GENERATED explanation https://evil.example 03001234567 <safe>',
    );
    expect(report).toContain('## [AI-GENERATED] AI explanation (not part of verdict or scoring)');
    expect(report).toContain('[AI-GENERATED] AI-GENERATED explanation');
    expect(report).not.toContain('https://evil.example');
    expect(report).not.toContain('03001234567');
    expect(report).not.toContain('<safe>');
    expect(report).toContain('[RULE MATCH]');
    expect(report).toContain('PK-001');
    expect(report).not.toContain('[AI-GENERATED] DANGEROUS');

    const hostile = buildMarkdownReport(
      result,
      'roman',
      '[click](javascript:alert(1)) ![alt](https://evil.example/x.png) data:text/html,<b>x</b>',
    );
    for (const line of hostile.split('\n')) expect(line).not.toContain('](');
    expect(hostile).not.toContain('![');
    expect(hostile).not.toMatch(/javascript\s*:/i);
    expect(hostile).not.toMatch(/data\s*:/i);
    expect(hostile).not.toContain('https://evil.example');
    expect(hostile).not.toContain('<b>');
  });
});
