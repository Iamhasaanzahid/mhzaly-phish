import { createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleAskRequest, onRequest as askOnRequest } from '../../functions/api/ask';
import {
  handleExplainRequest,
  resetExplainRateLimitForTests,
  type ExplainEnv,
} from '../../functions/api/explain';
import {
  AI_FAILURE_MESSAGE,
  AI_GATEWAY_QA_MODEL_DEFAULT,
  AI_MAX_ANSWER_CHARS,
  AI_MAX_QUESTION_CHARS,
  AI_QA_SYSTEM_PROMPT,
  type AiAskRequest,
} from '../lib/ai';
import { resetAiStatusCacheForTests } from '../lib/aiClient';
import { ResultCard } from '../components/ResultCard';
import { analyzeInput } from '../lib/analyze';
import { AI_CONSENT_STORAGE_KEY } from '../lib/ai';
import { getUi } from '../lib/i18n';
import { mockOptions } from './helpers';

const API_ASK = 'https://mhzaly-phish.pages.dev/api/ask';
const GATEWAY = 'https://ollama-cloud.mhzaly.workers.dev';

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

function validAsk(): AiAskRequest {
  return {
    verdict: 'DANGEROUS',
    score: 80,
    findings: [
      { ruleId: 'PK-001', title: 'Brand name ki naqal', evidence: 'jazzcash-verify-now[.]example' },
    ],
    indicators: [{ type: 'domain', value: 'jazzcash-verify-now[.]example' }],
    question: 'Ab main kya karun?',
  };
}

function askRequest(body: unknown, init: { method?: string; headers?: Record<string, string>; raw?: string } = {}): Request {
  const method = init.method ?? 'POST';
  const headers: Record<string, string> = { 'content-type': 'application/json', ...init.headers };
  const requestInit: RequestInit = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') requestInit.body = init.raw ?? JSON.stringify(body);
  return new Request(API_ASK, requestInit);
}

function gatewayEnv(overrides: Partial<ExplainEnv> = {}): ExplainEnv {
  return {
    AI_PROVIDER: 'ollama-cloud',
    AI_GATEWAY_URL: GATEWAY,
    AI_GATEWAY_TOKEN: 'test-secret-token',
    AI_GATEWAY_MODEL: 'llama-3.3-70b',
    ...overrides,
  };
}

function gatewayResponse(text: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({ message: { role: 'assistant', content: text } }),
  } as Response;
}

async function trapResult(extra = '') {
  return analyzeInput(`Turant verify karein: http://jazzcash-verify-now.example/login ${extra}`, mockOptions());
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Follow-up Q&A endpoint /api/ask', () => {
  it('enforces POST, same-origin, schema limits and sanitizes the question before sending', async () => {
    const env = gatewayEnv();
    expect((await handleAskRequest(askRequest(validAsk(), { method: 'GET' }), env)).status).toBe(405);
    expect(
      (await handleAskRequest(askRequest(validAsk(), { headers: { origin: 'https://evil.example' } }), env))
        .status,
    ).toBe(403);
    for (const extra of [
      { text: 'pasted message full text' },
      { message: 'pasted message full text' },
    ]) {
      const pasted = await handleAskRequest(askRequest({ ...validAsk(), ...extra }), env);
      expect(pasted.status).toBe(400);
      expect(await pasted.json()).toMatchObject({
        status: 'error',
        code: 'invalid_payload',
        error: 'Body has missing or unexpected fields',
      });
    }
    expect((await handleAskRequest(askRequest({ ...validAsk(), question: 'x' }), env)).status).toBe(400);
    expect(
      (await handleAskRequest(askRequest({ ...validAsk(), question: 'x'.repeat(AI_MAX_QUESTION_CHARS + 1) }), env))
        .status,
    ).toBe(400);
    expect((await handleAskRequest(askRequest(null, { raw: '{bad json' }), env)).status).toBe(400);
    const tooLarge = await handleAskRequest(
      askRequest(null, { raw: JSON.stringify({ ...validAsk(), pad: 'x'.repeat(5000) }) }),
      env,
    );
    expect(tooLarge.status).toBe(413);

    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      gatewayResponse('Theek hai, ab link mat kholen.'),
    );
    const res = await handleAskRequest(
      askRequest({ ...validAsk(), question: 'Kya https://evil.example safe hai aur 03001234567?' }),
      env,
      { fetcher: fetcher as unknown as typeof fetch },
    );
    expect(res.status).toBe(200);
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(init.body)) as { messages: { role: string; content: string }[] };
    expect(sent.messages[0]).toEqual({ role: 'system', content: AI_QA_SYSTEM_PROMPT });
    expect((sent as { model?: string }).model).toBe(AI_GATEWAY_QA_MODEL_DEFAULT);
    expect(sent.messages[1]?.content).toContain('QUESTION_DATA');
    expect(sent.messages[1]?.content).not.toContain('https://evil.example');
    expect(sent.messages[1]?.content).not.toContain('03001234567');
    expect(sent.messages[1]?.content).toContain('FINDINGS_DATA');
  });

  it('returns a sanitized AI answer from the gateway, capped and never in the verdict path', async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      gatewayResponse(
        'Ab is link ko mat kholen https://evil.example aur number 03001234567 par call na karein. ' +
          'JazzCash app se check karein. This is not a guarantee. ' +
          'A'.repeat(900),
      ),
    );
    const res = await handleAskRequest(askRequest(validAsk()), gatewayEnv(), {
      fetcher: fetcher as unknown as typeof fetch,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as { status: string; answer: string };
    expect(body.status).toBe('ok');
    expect(Array.from(body.answer).length).toBeLessThanOrEqual(AI_MAX_ANSWER_CHARS);
    expect(body.answer).not.toContain('https://evil.example');
    expect(body.answer).not.toContain('03001234567');
    expect(body.answer).toContain('JazzCash app se check karein');
  });

  it('returns the exact failure line on disabled, upstream error, timeout, failure and rate limit', async () => {
    const disabled = await handleAskRequest(askRequest(validAsk()), gatewayEnv({ AI_GATEWAY_TOKEN: undefined }));
    expect(disabled.status).toBe(503);
    expect(await disabled.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    const upstream = await handleAskRequest(askRequest(validAsk()), gatewayEnv(), {
      fetcher: (async () => gatewayResponse('', 502)) as unknown as typeof fetch,
    });
    expect(upstream.status).toBe(502);
    expect(await upstream.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    const timeout = await handleAskRequest(askRequest(validAsk()), gatewayEnv(), {
      fetcher: (async () => new Promise<Response>(() => undefined)) as unknown as typeof fetch,
      timeoutMs: 20,
    });
    expect(timeout.status).toBe(504);
    expect(await timeout.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    const empty = await handleAskRequest(askRequest(validAsk()), gatewayEnv(), {
      fetcher: (async () => gatewayResponse('')) as unknown as typeof fetch,
    });
    expect(empty.status).toBe(502);
    expect(await empty.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    resetExplainRateLimitForTests();
    const okFetcher = vi.fn(async () => gatewayResponse('Theek hai, ehtiyat karein.'));
    const opts = { rateLimitMax: 2, rateLimitWindowMs: 60_000, now: 1000, fetcher: okFetcher as unknown as typeof fetch };
    expect((await handleAskRequest(askRequest(validAsk()), gatewayEnv(), opts)).status).toBe(200);
    expect((await handleAskRequest(askRequest(validAsk()), gatewayEnv(), opts)).status).toBe(200);
    const limited = await handleAskRequest(askRequest(validAsk()), gatewayEnv(), opts);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
    expect(await limited.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });
    expect(okFetcher).toHaveBeenCalledTimes(2);
  });

  it('shares the per-IP budget with /api/explain and exposes onRequest', async () => {
    const env = gatewayEnv();
    resetExplainRateLimitForTests();
    const opts = { rateLimitMax: 1, rateLimitWindowMs: 60_000, now: 1000 };
    const first = await handleExplainRequest(
      new Request('https://mhzaly-phish.pages.dev/api/explain', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          verdict: validAsk().verdict,
          score: validAsk().score,
          findings: validAsk().findings,
          indicators: validAsk().indicators,
        }),
      }),
      env,
      { ...opts, fetcher: (async () => gatewayResponse('Theek hai.')) as unknown as typeof fetch },
    );
    expect(first.status).toBe(200);
    const second = await handleAskRequest(askRequest(validAsk()), env, opts);
    expect(second.status).toBe(429);
    expect(await second.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });
    const defaulted = await askOnRequest({ request: askRequest(validAsk()), env: {} });
    expect(defaulted.status).toBe(503);
    expect(await defaulted.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });
  });
});

describe('Follow-up Q&A UI inside the lazy AI explanation card', () => {
  function mockFetch(onAsk?: (init?: RequestInit) => Promise<Response>) {
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/ai-status')) return jsonResponse({ enabled: true });
      if (url.includes('/api/explain')) {
        return jsonResponse({ status: 'ok', explanation: 'Yeh findings khatarnak hain. Not a guarantee.' });
      }
      if (url.includes('/api/ask')) {
        if (onAsk) return onAsk(init);
        return jsonResponse({
          status: 'ok',
          answer: 'Ab link mat kholen https://evil.example aur 03001234567 par call na karein. Bank app se check karein.',
        });
      }
      throw new Error(`Unexpected fetch ${url}`);
    });
    vi.stubGlobal('fetch', fetcher);
    return fetcher;
  }

  it('sends only structured findings + question and renders a sanitized AI-GENERATED answer', async () => {
    window.localStorage.setItem(AI_CONSENT_STORAGE_KEY, '1');
    const secret = 'MERA PURA SECRET MESSAGE 0099887766';
    const result = await trapResult(secret);
    const before = JSON.stringify(result);
    const fetcher = mockFetch();
    const ui = getUi('roman');
    render(
      <ResultCard
        result={result}
        sampleLabel={null}
        resultRef={createRef<HTMLDivElement>()}
        lang="roman"
        ui={ui}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: ui.aiExplain }));
    expect(await screen.findByText('Yeh findings khatarnak hain. Not a guarantee.')).toBeInTheDocument();

    const input = screen.getByLabelText(ui.aiAskLabel);
    fireEvent.change(input, { target: { value: 'Ab main kya karun?' } });
    fireEvent.click(screen.getByRole('button', { name: ui.aiAskButton }));

    expect(await screen.findByText(/Bank app se check karein/)).toBeInTheDocument();
    expect(screen.queryByText(/evil\.example/)).not.toBeInTheDocument();
    expect(screen.queryByText(/03001234567/)).not.toBeInTheDocument();
    expect(screen.getAllByText(ui.aiPill).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('status', { name: ui.verdictAria(result.verdict, result.score) })).toBeInTheDocument();

    const askCall = fetcher.mock.calls.find(([input]) => String(input).includes('/api/ask'));
    expect(askCall).toBeTruthy();
    const bodyText = String((askCall?.[1] as RequestInit).body);
    expect(bodyText).not.toContain(secret);
    expect(bodyText).not.toContain('Turant verify karein');
    const sent = JSON.parse(bodyText) as AiAskRequest;
    expect(sent.question).toBe('Ab main kya karun?');
    expect(Object.keys(sent).sort()).toEqual(['findings', 'indicators', 'question', 'score', 'verdict']);
    expect(JSON.stringify(result)).toBe(before);
  });

  it('keeps the explanation and verdict when a follow-up fails, showing the exact failure line', async () => {
    window.localStorage.setItem(AI_CONSENT_STORAGE_KEY, '1');
    const result = await trapResult();
    mockFetch(async () => jsonResponse({ status: 'error', error: AI_FAILURE_MESSAGE }, 502));
    const ui = getUi('roman');
    render(
      <ResultCard
        result={result}
        sampleLabel={null}
        resultRef={createRef<HTMLDivElement>()}
        lang="roman"
        ui={ui}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: ui.aiExplain }));
    expect(await screen.findByText('Yeh findings khatarnak hain. Not a guarantee.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: ui.aiSuggestions[0] }));
    await waitFor(() =>
      expect(screen.getAllByRole('alert').some((node) => node.textContent === ui.aiAskError)).toBe(true),
    );
    expect(screen.getByText('Yeh findings khatarnak hain. Not a guarantee.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: ui.aiExplain })).toBeInTheDocument();
  });
});
