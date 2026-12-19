import {
  AI_DAILY_GLOBAL_MAX,
  AI_FAILURE_MESSAGE,
  AI_GATEWAY_FALLBACK_MODEL_DEFAULT,
  AI_GATEWAY_MODEL_DEFAULT,
  AI_GATEWAY_QA_FALLBACK_MODEL_DEFAULT,
  AI_GATEWAY_QA_MODEL_DEFAULT,
  AI_MODEL_DEFAULT,
  AI_RATE_LIMIT_MAX,
  AI_RATE_LIMIT_WINDOW_MS,
  AI_STATUS_RATE_LIMIT_MAX,
  AI_SYSTEM_PROMPT,
  AI_TIMEOUT_MS,
  buildAiUserPrompt,
  sanitizeAiOutput,
  validateAiExplainPayload,
  type AiExplainRequest,
  type AiProvider,
} from '../../src/lib/ai';

export interface AiBinding {
  run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
}

export interface ExplainEnv {
  AI_PROVIDER?: string;
  AI?: AiBinding;
  AI_MODEL?: string;
  /** Deployed private Ollama-compatible Cloudflare Worker (calls Workers AI directly). */
  AI_GATEWAY_URL?: string;
  AI_GATEWAY_TOKEN?: string;
  AI_GATEWAY_MODEL?: string;
  AI_GATEWAY_FALLBACK_MODEL?: string;
  AI_GATEWAY_QA_MODEL?: string;
  AI_GATEWAY_QA_FALLBACK_MODEL?: string;
  OLLAMA_URL?: string;
  OLLAMA_MODEL?: string;
  /** Optional override for the best-effort daily global AI cap (default 500). */
  AI_DAILY_GLOBAL_MAX?: string;
}

interface PagesContext {
  request: Request;
  env?: ExplainEnv;
}

export interface ExplainOptions {
  now?: number;
  timeoutMs?: number;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  dailyLimitMax?: number;
  fetcher?: typeof fetch;
}

interface OriginCheck {
  allowed: boolean;
  origin: string | null;
}

/** Strict same-origin check: no wildcard CORS, no cross-origin reads. */
export function checkSameOrigin(request: Request): OriginCheck {
  if (request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
    return { allowed: false, origin: null };
  }
  const header = request.headers.get('origin');
  if (!header) return { allowed: true, origin: null };
  try {
    const actual = new URL(request.url).origin;
    const parsed = new URL(header).origin;
    if (parsed === actual) return { allowed: true, origin: parsed };
  } catch {
    return { allowed: false, origin: null };
  }
  return { allowed: false, origin: null };
}

function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0';
}

function parseGatewayBase(raw: string | undefined): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

function hasGatewayConfig(env: ExplainEnv | undefined): boolean {
  const token = typeof env?.AI_GATEWAY_TOKEN === 'string' ? env.AI_GATEWAY_TOKEN.trim() : '';
  return Boolean(token && parseGatewayBase(env?.AI_GATEWAY_URL));
}

/**
 * Provider selected from env. `ollama` is local-dev only and never active in
 * production; `ollama-cloud` talks server-side to our deployed private
 * Cloudflare Worker (Ollama-compatible API, which calls Cloudflare Workers AI)
 * and is only enabled when both its URL and token are configured. Cloudflare
 * AI Gateway is not in this request path.
 */
export function resolveProvider(env: ExplainEnv | undefined, request?: Request): AiProvider {
  const raw = typeof env?.AI_PROVIDER === 'string' ? env.AI_PROVIDER.trim().toLowerCase() : '';
  if (raw === 'workers-ai') return 'workers-ai';
  if (raw === 'ollama-cloud') return hasGatewayConfig(env) ? 'ollama-cloud' : 'none';
  if (raw === 'ollama') {
    if (!request) return 'none';
    try {
      if (isLocalHost(new URL(request.url).hostname)) return 'ollama';
    } catch {
      return 'none';
    }
  }
  return 'none';
}

export function isAiEnabled(env: ExplainEnv | undefined, request?: Request): boolean {
  return resolveProvider(env, request) !== 'none';
}

const rateBuckets = new Map<string, number[]>();

interface DailyCapState {
  day: string;
  count: number;
}

let dailyCapState: DailyCapState = { day: '', count: 0 };

export function resetExplainRateLimitForTests(): void {
  rateBuckets.clear();
  dailyCapState = { day: '', count: 0 };
}

function checkRateLimit(
  key: string,
  now: number,
  max: number,
  windowMs: number,
): { allowed: boolean; retryAfterSeconds?: number } {
  const cutoff = now - windowMs;
  const existing = (rateBuckets.get(key) ?? []).filter((timestamp) => timestamp > cutoff);
  if (existing.length >= max) {
    const oldest = existing[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, existing);
    return { allowed: false, retryAfterSeconds };
  }
  existing.push(now);
  rateBuckets.set(key, existing);
  return { allowed: true };
}

function clientKey(request: Request): string {
  const direct = request.headers.get('cf-connecting-ip')?.trim();
  if (direct) return direct;
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || 'local';
}

/** Shared per-IP rate limiter used by /api/explain and /api/ask. */
export function checkRequestRateLimit(
  request: Request,
  now: number,
  max: number = AI_RATE_LIMIT_MAX,
  windowMs: number = AI_RATE_LIMIT_WINDOW_MS,
): { allowed: boolean; retryAfterSeconds?: number } {
  return checkRateLimit(clientKey(request), now, max, windowMs);
}

/** Separate per-IP limiter for the cheap GET /api/ai-status endpoint. */
export function checkAiStatusRateLimit(
  request: Request,
  now: number,
  max: number = AI_STATUS_RATE_LIMIT_MAX,
  windowMs: number = AI_RATE_LIMIT_WINDOW_MS,
): { allowed: boolean; retryAfterSeconds?: number } {
  return checkRateLimit(`ai-status:${clientKey(request)}`, now, max, windowMs);
}

function utcDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function secondsUntilNextUtcDay(now: number): number {
  const date = new Date(now);
  const nextMidnight = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(1, Math.ceil((nextMidnight - now) / 1000));
}

/**
 * Best-effort global daily cap shared by /api/explain and /api/ask within a
 * warm isolate. Resets at UTC midnight. The hard account-wide spend guard
 * belongs in the private ollama-cloud Worker or Cloudflare AI Gateway /
 * Workers AI limits.
 */
export function checkGlobalDailyCap(
  now: number,
  max: number = AI_DAILY_GLOBAL_MAX,
): { allowed: boolean; retryAfterSeconds?: number } {
  const day = utcDayKey(now);
  if (dailyCapState.day !== day) dailyCapState = { day, count: 0 };
  const limit =
    Number.isFinite(max) && max >= 0 ? Math.floor(max) : AI_DAILY_GLOBAL_MAX;
  if (dailyCapState.count >= limit) {
    return { allowed: false, retryAfterSeconds: secondsUntilNextUtcDay(now) };
  }
  dailyCapState.count += 1;
  return { allowed: true };
}

export function resolveDailyGlobalMax(
  env: ExplainEnv | undefined,
  override?: number,
): number {
  if (typeof override === 'number' && Number.isFinite(override) && override >= 0) {
    return Math.floor(override);
  }
  const raw = env?.AI_DAILY_GLOBAL_MAX;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Number(raw.trim());
    if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
  }
  return AI_DAILY_GLOBAL_MAX;
}

const BASE_HEADERS: Record<string, string> = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

export function jsonResponse(
  data: unknown,
  status: number,
  origin: string | null,
  extra: Record<string, string> = {},
): Response {
  const headers: Record<string, string> = { ...BASE_HEADERS, ...extra };
  if (origin) {
    headers['access-control-allow-origin'] = origin;
    headers['vary'] = 'Origin';
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export function errorBody(code: string, error: string) {
  return { status: 'error' as const, code, error };
}

function parseOllamaBase(raw: string | undefined): string {
  const value = typeof raw === 'string' && raw.trim() ? raw.trim() : 'http://localhost:11434';
  const url = new URL(value);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('OLLAMA_URL must be http or https');
  }
  if (url.username || url.password) {
    throw new Error('OLLAMA_URL must not contain credentials');
  }
  return url.toString().replace(/\/$/, '');
}

function abortError(): Error {
  const error = new Error('AI request timed out');
  error.name = 'AbortError';
  return error;
}

function waitWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

/** Extract generated text from both Workers AI and OpenAI-compatible response shapes. */
export function extractGeneratedText(result: unknown): string {
  if (typeof result === 'string') return result;
  if (!result || typeof result !== 'object') return '';
  const record = result as Record<string, unknown>;
  if (typeof record.response === 'string') return record.response;
  if (typeof record.output_text === 'string') return record.output_text;
  if (Array.isArray(record.choices)) {
    for (const choice of record.choices) {
      if (!choice || typeof choice !== 'object') continue;
      const choiceRecord = choice as Record<string, unknown>;
      const message = choiceRecord.message;
      if (message && typeof message === 'object') {
        const content = (message as Record<string, unknown>).content;
        if (typeof content === 'string') return content;
        if (Array.isArray(content)) {
          const joined = content
            .map((part) => {
              if (typeof part === 'string') return part;
              if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
                return (part as { text: string }).text;
              }
              return '';
            })
            .join('');
          if (joined) return joined;
        }
      }
      if (typeof choiceRecord.text === 'string') return choiceRecord.text;
    }
  }
  if (record.message && typeof record.message === 'object') {
    const content = (record.message as Record<string, unknown>).content;
    if (typeof content === 'string') return content;
  }
  if (record.result && typeof record.result === 'object') {
    return extractGeneratedText(record.result);
  }
  return '';
}

export interface AiPrompt {
  system: string;
  user: string;
}

function chatMessages(prompt: AiPrompt) {
  return [
    { role: 'system', content: prompt.system },
    { role: 'user', content: prompt.user },
  ];
}

async function callWorkersAi(
  env: ExplainEnv,
  prompt: AiPrompt,
  signal: AbortSignal,
): Promise<string> {
  const binding = env.AI;
  if (!binding || typeof binding.run !== 'function') {
    throw new Error('Workers AI binding is missing');
  }
  const model =
    typeof env.AI_MODEL === 'string' && env.AI_MODEL.trim() ? env.AI_MODEL.trim() : AI_MODEL_DEFAULT;
  const result = await waitWithAbort(
    binding.run(model, {
      messages: chatMessages(prompt),
      max_completion_tokens: 400,
      temperature: 0.2,
      chat_template_kwargs: { enable_thinking: false },
    }),
    signal,
  );
  return extractGeneratedText(result);
}

async function callOllama(
  env: ExplainEnv,
  prompt: AiPrompt,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<string> {
  const model = typeof env.OLLAMA_MODEL === 'string' ? env.OLLAMA_MODEL.trim() : '';
  if (!model) throw new Error('OLLAMA_MODEL is missing');
  const base = parseGatewayBase(env.OLLAMA_URL) ?? parseOllamaBase(env.OLLAMA_URL);
  const requestPromise = fetcher(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      model,
      messages: chatMessages(prompt),
      stream: false,
      options: { temperature: 0.2, num_predict: 400 },
    }),
    signal,
  }).then(async (response) => {
    if (!response.ok) throw new Error(`Ollama upstream HTTP ${response.status}`);
    const data: unknown = await response.json();
    return extractGeneratedText(data);
  });
  return waitWithAbort(requestPromise, signal);
}

async function requestGatewayChat(
  base: string,
  token: string,
  model: string,
  prompt: AiPrompt,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<string> {
  const requestPromise = fetcher(`${base}/api/chat`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      model,
      messages: chatMessages(prompt),
      stream: false,
      options: { temperature: 0.2, num_predict: 450 },
    }),
    signal,
  }).then(async (response) => {
    if (!response.ok) throw new Error(`AI Worker upstream HTTP ${response.status}`);
    const data: unknown = await response.json();
    return extractGeneratedText(data);
  });
  return waitWithAbort(requestPromise, signal);
}

/**
 * Server-side call to our deployed private Cloudflare Worker
 * (Ollama-compatible API, which calls Cloudflare Workers AI directly).
 * Tries the configured primary model, then a fallback model when the primary
 * returns no usable text (for example a reasoning-only empty response).
 */
async function callOllamaCloud(
  env: ExplainEnv,
  prompt: AiPrompt,
  signal: AbortSignal,
  fetcher: typeof fetch,
  modelsOverride?: string[],
): Promise<string> {
  const base = parseGatewayBase(env.AI_GATEWAY_URL);
  const token = typeof env.AI_GATEWAY_TOKEN === 'string' ? env.AI_GATEWAY_TOKEN.trim() : '';
  if (!base || !token) throw new Error('AI Worker configuration is missing');
  const primary =
    typeof env.AI_GATEWAY_MODEL === 'string' && env.AI_GATEWAY_MODEL.trim()
      ? env.AI_GATEWAY_MODEL.trim()
      : AI_GATEWAY_MODEL_DEFAULT;
  const fallback =
    typeof env.AI_GATEWAY_FALLBACK_MODEL === 'string' && env.AI_GATEWAY_FALLBACK_MODEL.trim()
      ? env.AI_GATEWAY_FALLBACK_MODEL.trim()
      : AI_GATEWAY_FALLBACK_MODEL_DEFAULT;
  const models =
    modelsOverride && modelsOverride.length > 0
      ? Array.from(new Set(modelsOverride.filter((model) => model.trim())))
      : primary === fallback
        ? [primary]
        : [primary, fallback];
  let lastError: unknown = null;
  for (const model of models) {
    try {
      const text = await requestGatewayChat(base, token, model, prompt, signal, fetcher);
      if (text.trim()) return text;
    } catch (error) {
      lastError = error;
      if (signal.aborted) break;
    }
  }
  if (lastError) throw lastError;
  return '';
}

/** Call the configured provider. Throws on failure; callers sanitize the text. */
export async function callAiProvider(
  env: ExplainEnv,
  request: Request,
  prompt: AiPrompt,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
  modelsOverride?: string[],
): Promise<string> {
  const provider = resolveProvider(env, request);
  if (provider === 'workers-ai') return callWorkersAi(env, prompt, signal);
  if (provider === 'ollama') return callOllama(env, prompt, signal, fetcher);
  if (provider === 'ollama-cloud') return callOllamaCloud(env, prompt, signal, fetcher, modelsOverride);
  throw new Error('AI provider is disabled');
}

/** Model order for follow-up Q&A (override via env; defaults to llama then mistral). */
export function resolveAskModels(env: ExplainEnv | undefined): string[] {
  const primary =
    typeof env?.AI_GATEWAY_QA_MODEL === 'string' && env.AI_GATEWAY_QA_MODEL.trim()
      ? env.AI_GATEWAY_QA_MODEL.trim()
      : AI_GATEWAY_QA_MODEL_DEFAULT;
  const fallback =
    typeof env?.AI_GATEWAY_QA_FALLBACK_MODEL === 'string' &&
    env.AI_GATEWAY_QA_FALLBACK_MODEL.trim()
      ? env.AI_GATEWAY_QA_FALLBACK_MODEL.trim()
      : AI_GATEWAY_QA_FALLBACK_MODEL_DEFAULT;
  return primary === fallback ? [primary] : [primary, fallback];
}

export async function readLimitedBody(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false }> {
  const lengthHeader = request.headers.get('content-length');
  if (lengthHeader !== null) {
    const declared = Number(lengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) return { ok: false };
  }
  if (!request.body) {
    const text = await request.text();
    return new TextEncoder().encode(text).byteLength > maxBytes
      ? { ok: false }
      : { ok: true, text };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}

export async function handleExplainRequest(
  request: Request,
  env: ExplainEnv = {},
  options: ExplainOptions = {},
): Promise<Response> {
  const originCheck = checkSameOrigin(request);
  const origin = originCheck.origin;
  if (!originCheck.allowed) {
    return jsonResponse(errorBody('forbidden_origin', 'Cross-origin requests are not allowed'), 403, null);
  }

  const method = request.method.toUpperCase();
  if (method === 'OPTIONS') {
    const headers: Record<string, string> = {
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '600',
      'cache-control': 'no-store',
    };
    if (origin) {
      headers['access-control-allow-origin'] = origin;
      headers['vary'] = 'Origin';
    }
    return new Response(null, { status: 204, headers });
  }

  if (method !== 'POST') {
    return jsonResponse(errorBody('method_not_allowed', 'Method not allowed'), 405, origin, {
      allow: 'POST, OPTIONS',
    });
  }

  const contentType = request.headers.get('content-type')?.trim() ?? '';
  if (!/^application\/json(?:\s*;.*)?$/i.test(contentType)) {
    return jsonResponse(errorBody('invalid_content_type', 'Content-Type must be application/json'), 415, origin);
  }

  const body = await readLimitedBody(request, 4096);
  if (!body.ok) {
    return jsonResponse(errorBody('payload_too_large', 'Body must be at most 4 KB'), 413, origin);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    return jsonResponse(errorBody('invalid_json', 'Body must be valid JSON'), 400, origin);
  }
  const validation = validateAiExplainPayload(parsed);
  if (!validation.ok) {
    return jsonResponse(errorBody('invalid_payload', validation.error), 400, origin);
  }
  const payload: AiExplainRequest = validation.value;

  const now = options.now ?? Date.now();
  const rate = checkRateLimit(
    clientKey(request),
    now,
    options.rateLimitMax ?? AI_RATE_LIMIT_MAX,
    options.rateLimitWindowMs ?? AI_RATE_LIMIT_WINDOW_MS,
  );
  if (!rate.allowed) {
    return jsonResponse(
      errorBody('rate_limited', AI_FAILURE_MESSAGE),
      429,
      origin,
      { 'retry-after': String(rate.retryAfterSeconds ?? 60) },
    );
  }

  const provider = resolveProvider(env, request);
  if (provider === 'none') {
    return jsonResponse(errorBody('ai_disabled', AI_FAILURE_MESSAGE), 503, origin);
  }

  const daily = checkGlobalDailyCap(now, resolveDailyGlobalMax(env, options.dailyLimitMax));
  if (!daily.allowed) {
    return jsonResponse(
      errorBody('daily_limit_reached', AI_FAILURE_MESSAGE),
      429,
      origin,
      { 'retry-after': String(daily.retryAfterSeconds ?? 60) },
    );
  }

  const timeoutMs = options.timeoutMs ?? AI_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const userPrompt = buildAiUserPrompt(payload);

  try {
    const raw = await callAiProvider(
      env,
      request,
      { system: AI_SYSTEM_PROMPT, user: userPrompt },
      controller.signal,
      options.fetcher ?? fetch,
    );
    const explanation = sanitizeAiOutput(raw);
    if (!explanation) {
      console.error('[api/explain] provider returned no usable text');
      return jsonResponse(errorBody('ai_unavailable', AI_FAILURE_MESSAGE), 502, origin);
    }
    return jsonResponse({ status: 'ok', explanation }, 200, origin);
  } catch (error) {
    console.error(
      '[api/explain] provider failed:',
      error instanceof Error ? `${error.name}: ${error.message}` : 'unknown error',
    );
    const isTimeout =
      controller.signal.aborted ||
      (error instanceof Error && (error.name === 'AbortError' || /timed out|aborted/i.test(error.message)));
    return jsonResponse(
      errorBody(isTimeout ? 'ai_timeout' : 'ai_unavailable', AI_FAILURE_MESSAGE),
      isTimeout ? 504 : 502,
      origin,
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleExplainRequest(context.request, context.env ?? {});
}

export default {
  async onRequest(context: PagesContext): Promise<Response> {
    return onRequest(context);
  },
};
