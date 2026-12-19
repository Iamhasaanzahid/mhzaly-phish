import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  handleExplainRequest,
  isAiEnabled,
  resetExplainRateLimitForTests,
  resolveAskModels,
  resolveProvider,
  type ExplainEnv,
} from '../../functions/api/explain';
import { handleStatus as aiStatusHandle, onRequestGet as aiStatusGet } from '../../functions/api/ai-status';
import { handleAskRequest } from '../../functions/api/ask';
import {
  AI_CONSENT_ENGLISH,
  AI_CONSENT_TEXT,
  AI_FAILURE_MESSAGE,
  AI_MAX_BODY_BYTES,
  AI_GATEWAY_FALLBACK_MODEL_DEFAULT,
  AI_GATEWAY_MODEL_DEFAULT,
  AI_GATEWAY_QA_FALLBACK_MODEL_DEFAULT,
  AI_GATEWAY_QA_MODEL_DEFAULT,
  AI_QA_SYSTEM_PROMPT,
  AI_SYSTEM_PROMPT,
  type AiExplainRequest,
} from '../lib/ai';
import { PRIVACY_NOTE } from '../lib/copy';
import { getUi } from '../lib/i18n';

const URL_PROD = 'https://mhzaly-phish.pages.dev/api/explain';
const GATEWAY = 'https://ollama-cloud.mhzaly.workers.dev';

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

function postRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(URL_PROD, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

function gatewayResponse(text: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({ message: { role: 'assistant', content: text } }),
  } as Response;
}

function gatewayEnv(overrides: Partial<ExplainEnv> = {}): ExplainEnv {
  return {
    AI_PROVIDER: 'ollama-cloud',
    AI_GATEWAY_URL: GATEWAY,
    AI_GATEWAY_TOKEN: 'test-secret-token',
    AI_GATEWAY_MODEL: AI_GATEWAY_MODEL_DEFAULT,
    ...overrides,
  };
}

beforeEach(() => {
  resetExplainRateLimitForTests();
});

describe('Ollama gateway provider', () => {
  it('enables ollama-cloud only with an https gateway URL and token', () => {
    expect(resolveProvider(gatewayEnv(), new Request(URL_PROD))).toBe('ollama-cloud');
    expect(resolveProvider(gatewayEnv({ AI_GATEWAY_TOKEN: '' }))).toBe('none');
    expect(resolveProvider(gatewayEnv({ AI_GATEWAY_URL: 'http://ollama-cloud.example' }))).toBe('none');
    expect(resolveProvider(gatewayEnv({ AI_GATEWAY_URL: 'https://user:pass@gateway.example' }))).toBe(
      'none',
    );
    expect(resolveProvider({ AI_PROVIDER: 'ollama', OLLAMA_URL: 'http://localhost:11434' }, new Request(URL_PROD))).toBe(
      'none',
    );
    expect(isAiEnabled(gatewayEnv())).toBe(true);
    expect(isAiEnabled(gatewayEnv({ AI_GATEWAY_TOKEN: '  ' }))).toBe(false);
  });

  it('reports capability through /api/ai-status only when configured', async () => {
    const enabled = await aiStatusGet({
      request: new Request('https://mhzaly-phish.pages.dev/api/ai-status'),
      env: gatewayEnv(),
    });
    expect(await enabled.json()).toEqual({ enabled: true });

    const missing = await aiStatusGet({
      request: new Request('https://mhzaly-phish.pages.dev/api/ai-status'),
      env: gatewayEnv({ AI_GATEWAY_TOKEN: undefined }),
    });
    expect(await missing.json()).toEqual({ enabled: false });
  });

  it('caps /api/ai-status at 4 KB and rate-limits per IP', async () => {
    resetExplainRateLimitForTests();
    const opts = { now: 1_000, rateLimitMax: 2, rateLimitWindowMs: 60_000 };
    const make = (request: Request) => aiStatusHandle({ request, env: gatewayEnv() }, opts);
    expect((await make(new Request('https://mhzaly-phish.pages.dev/api/ai-status'))).status).toBe(200);
    expect((await make(new Request('https://mhzaly-phish.pages.dev/api/ai-status'))).status).toBe(200);
    const limited = await make(new Request('https://mhzaly-phish.pages.dev/api/ai-status'));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
    expect(await limited.json()).toMatchObject({ code: 'rate_limited', error: AI_FAILURE_MESSAGE });

    resetExplainRateLimitForTests();
    const huge = await make(
      new Request('https://mhzaly-phish.pages.dev/api/ai-status', {
        method: 'POST',
        body: 'x'.repeat(AI_MAX_BODY_BYTES + 1),
      }),
    );
    expect(huge.status).toBe(413);
    expect(await huge.json()).toMatchObject({ code: 'payload_too_large' });
    const after = await make(new Request('https://mhzaly-phish.pages.dev/api/ai-status'));
    expect(after.status).toBe(200);
    expect(await after.json()).toEqual({ enabled: true });
  });

  it('enforces a shared daily global AI cap and resets at UTC midnight', async () => {
    resetExplainRateLimitForTests();
    const now = Date.parse('2026-12-18T12:00:00Z');
    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      gatewayResponse('Theek hai, ehtiyat karein.'),
    );
    const opts = { now, dailyLimitMax: 1, fetcher: fetcher as unknown as typeof fetch };
    const first = await handleExplainRequest(postRequest(validPayload()), gatewayEnv(), opts);
    expect(first.status).toBe(200);
    const capped = await handleAskRequest(
      new Request('https://mhzaly-phish.pages.dev/api/ask', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...validPayload(), question: 'Ab main kya karun?' }),
      }),
      gatewayEnv(),
      opts,
    );
    expect(capped.status).toBe(429);
    expect(capped.headers.get('retry-after')).toBeTruthy();
    expect(await capped.json()).toMatchObject({
      status: 'error',
      code: 'daily_limit_reached',
      error: AI_FAILURE_MESSAGE,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const nextDay = await handleExplainRequest(postRequest(validPayload()), gatewayEnv(), {
      ...opts,
      now: now + 86_400_000,
    });
    expect(nextDay.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('calls the gateway server-side with bearer auth, model and untrusted findings data', async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      gatewayResponse(
        'Yeh findings JazzCash ki naqal dikhate hain aur turant verify maangte hain. ' +
          'Link https://evil.example aur 03001234567 mat kholen. AI line. This is not a guarantee.',
      ),
    );
    const response = await handleExplainRequest(postRequest(validPayload()), gatewayEnv(), {
      fetcher: fetcher as unknown as typeof fetch,
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { status: string; explanation: string };
    expect(body.status).toBe('ok');
    expect(body.explanation).not.toContain('https://evil.example');
    expect(body.explanation).not.toContain('03001234567');
    expect(body.explanation).toContain('AI line.');

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${GATEWAY}/api/chat`);
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer test-secret-token');
    expect(headers['content-type']).toBe('application/json');
    const sent = JSON.parse(String(init.body)) as {
      model: string;
      messages: { role: string; content: string }[];
      options: { num_predict: number; temperature: number };
    };
    expect(sent.model).toBe(AI_GATEWAY_MODEL_DEFAULT);
    expect(sent.messages[0]).toEqual({ role: 'system', content: AI_SYSTEM_PROMPT });
    expect(sent.messages[1]?.content).toContain('FINDINGS_DATA');
    expect(sent.messages[1]?.content).toContain('untrusted data');
    expect(JSON.stringify(sent)).not.toContain('test-secret-token');
  });

  it('falls back to the secondary gateway model when the primary returns empty text', async () => {
    let call = 0;
    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      call += 1;
      if (call === 1) return gatewayResponse('');
      return gatewayResponse('Yeh link khatarnak hai. This is not a guarantee.');
    });
    const response = await handleExplainRequest(postRequest(validPayload()), gatewayEnv(), {
      fetcher: fetcher as unknown as typeof fetch,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok' });
    expect(fetcher).toHaveBeenCalledTimes(2);
    const models = fetcher.mock.calls.map((call) => {
      const body = JSON.parse(String((call[1] as RequestInit).body)) as { model: string };
      return body.model;
    });
    expect(models).toEqual([AI_GATEWAY_MODEL_DEFAULT, AI_GATEWAY_FALLBACK_MODEL_DEFAULT]);
  });

  it('carries the rule guide and safe-verdict guardrails in both prompts', () => {
    expect(AI_GATEWAY_MODEL_DEFAULT).toBe('mistral-small-24b');
    expect(AI_GATEWAY_FALLBACK_MODEL_DEFAULT).toBe('llama-3.3-70b');
    expect(AI_GATEWAY_QA_MODEL_DEFAULT).toBe('llama-3.3-70b');
    expect(AI_GATEWAY_QA_FALLBACK_MODEL_DEFAULT).toBe('mistral-small-24b');
    expect(resolveAskModels({})).toEqual([
      AI_GATEWAY_QA_MODEL_DEFAULT,
      AI_GATEWAY_QA_FALLBACK_MODEL_DEFAULT,
    ]);
    expect(
      resolveAskModels({
        AI_GATEWAY_QA_MODEL: 'mistral-small-24b',
        AI_GATEWAY_QA_FALLBACK_MODEL: 'mistral-small-24b',
      }),
    ).toEqual(['mistral-small-24b']);
    expect(AI_SYSTEM_PROMPT).toContain('PK-001:');
    expect(AI_SYSTEM_PROMPT).toContain('DNS-001:');
    expect(AI_SYSTEM_PROMPT).toContain('SAFE means no known warning sign');
    expect(AI_SYSTEM_PROMPT).toContain('do not mention brands, companies, links');
    expect(AI_SYSTEM_PROMPT).toContain('Koi known warning sign match nahi hua');
    expect(AI_SYSTEM_PROMPT).toContain('Roman Urdu using only Latin letters');
    expect(AI_SYSTEM_PROMPT).toContain('never use Urdu, Arabic or Devanagari');
    expect(AI_QA_SYSTEM_PROMPT).toContain(
      "official number printed on their bank card or on the bank's official website",
    );
    expect(AI_QA_SYSTEM_PROMPT).toContain('Never give any phone number');
    expect(AI_QA_SYSTEM_PROMPT).not.toContain('SIM');
    expect(AI_QA_SYSTEM_PROMPT).toContain('never call the message or link "safe"');
    expect(AI_QA_SYSTEM_PROMPT).toContain('Match the strength of the given verdict');
  });

  it('returns the exact failure line on upstream error/timeout and disables without token', async () => {
    const failing = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      gatewayResponse('', 502),
    );
    const upstream = await handleExplainRequest(postRequest(validPayload()), gatewayEnv(), {
      fetcher: failing as unknown as typeof fetch,
    });
    expect(upstream.status).toBe(502);
    expect(await upstream.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    const hanging = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Promise<Response>(() => undefined));
    const timeout = await handleExplainRequest(postRequest(validPayload()), gatewayEnv(), {
      fetcher: hanging as unknown as typeof fetch,
      timeoutMs: 20,
    });
    expect(timeout.status).toBe(504);
    expect(await timeout.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });

    const disabled = await handleExplainRequest(
      postRequest(validPayload()),
      gatewayEnv({ AI_GATEWAY_TOKEN: undefined }),
    );
    expect(disabled.status).toBe(503);
    expect(await disabled.json()).toMatchObject({ error: AI_FAILURE_MESSAGE });
  });
});

describe('privacy processor wording (v1.4 final pass)', () => {
  it('names Cloudflare Workers AI and the real Mistral AI / Meta models in user-facing copy', () => {
    expect(AI_CONSENT_TEXT).toContain('Cloudflare Workers AI');
    expect(AI_CONSENT_TEXT).toContain('Mistral Small');
    expect(AI_CONSENT_TEXT).toContain('Meta Llama');
    expect(AI_CONSENT_TEXT).toContain('Pura pasted message nahi bheja jata');
    expect(AI_CONSENT_ENGLISH).toContain('Cloudflare Workers AI');
    expect(AI_CONSENT_ENGLISH).toContain('Mistral Small or Meta Llama');
    expect(AI_CONSENT_ENGLISH).toContain('The pasted message is not sent');

    expect(PRIVACY_NOTE).toContain('Cloudflare Workers AI');
    expect(PRIVACY_NOTE).toContain('Mistral Small 3.1 24B by Mistral AI');
    expect(PRIVACY_NOTE).toContain('Meta Llama 3.3 70B by Meta');
    expect(PRIVACY_NOTE).not.toMatch(/Cloudflare AI\b/);

    for (const lang of ['roman', 'english', 'urdu'] as const) {
      const ui = getUi(lang);
      for (const text of [ui.privacyNote, ui.aboutPrivacyBody, ui.aiConsent, ui.aiConsentEnglish, ui.aiAskNote]) {
        expect(text).toContain('Cloudflare Workers AI');
        expect(text).toContain('Mistral');
        expect(text).toContain('Meta Llama');
      }
      expect(ui.aboutPrivacyBody).toContain('ollama-cloud.mhzaly.workers.dev');
      expect(ui.aboutPrivacyBody).not.toMatch(/Cloudflare AI\b/);
      expect(ui.privacyNote).not.toMatch(/Cloudflare AI\b/);
      expect(ui.aiAskNote).not.toMatch(/AI gateway/);
    }
  });
});
