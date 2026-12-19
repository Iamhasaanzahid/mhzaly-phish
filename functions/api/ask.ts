import {
  AI_FAILURE_MESSAGE,
  AI_MAX_ANSWER_CHARS,
  AI_MAX_BODY_BYTES,
  AI_MAX_QUESTION_CHARS,
  AI_QA_SYSTEM_PROMPT,
  AI_TIMEOUT_MS,
  buildAiQuestionPrompt,
  sanitizeAiOutput,
  validateAiAskPayload,
} from '../../src/lib/ai';
import {
  callAiProvider,
  checkGlobalDailyCap,
  checkRequestRateLimit,
  checkSameOrigin,
  errorBody,
  jsonResponse,
  readLimitedBody,
  resolveAskModels,
  resolveDailyGlobalMax,
  resolveProvider,
  type ExplainEnv,
  type ExplainOptions,
} from './explain';

interface PagesContext {
  request: Request;
  env?: ExplainEnv;
}

/**
 * Follow-up Q&A about an existing check: POST only, same-origin, JSON, <= 4 KB.
 * Reuses the same structured findings payload plus a short defanged question;
 * the answer never changes the deterministic verdict or score.
 */
export async function handleAskRequest(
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

  const body = await readLimitedBody(request, AI_MAX_BODY_BYTES);
  if (!body.ok) {
    return jsonResponse(errorBody('payload_too_large', 'Body must be at most 4 KB'), 413, origin);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    return jsonResponse(errorBody('invalid_json', 'Body must be valid JSON'), 400, origin);
  }
  const validation = validateAiAskPayload(parsed);
  if (!validation.ok) {
    return jsonResponse(errorBody('invalid_payload', validation.error), 400, origin);
  }
  const { question, ...payload } = validation.value;
  const cleanQuestion = sanitizeAiOutput(question, AI_MAX_QUESTION_CHARS);
  if (!cleanQuestion) {
    return jsonResponse(errorBody('invalid_question', 'Question is empty after cleanup'), 400, origin);
  }

  const now = options.now ?? Date.now();
  const rate = checkRequestRateLimit(
    request,
    now,
    options.rateLimitMax,
    options.rateLimitWindowMs,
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
  const userPrompt = buildAiQuestionPrompt(payload, cleanQuestion);

  try {
    const raw = await callAiProvider(
      env,
      request,
      { system: AI_QA_SYSTEM_PROMPT, user: userPrompt },
      controller.signal,
      options.fetcher ?? fetch,
      resolveAskModels(env),
    );
    const answer = sanitizeAiOutput(raw, AI_MAX_ANSWER_CHARS);
    if (!answer) {
      console.error('[api/ask] provider returned no usable text');
      return jsonResponse(errorBody('ai_unavailable', AI_FAILURE_MESSAGE), 502, origin);
    }
    return jsonResponse({ status: 'ok', answer }, 200, origin);
  } catch (error) {
    console.error(
      '[api/ask] provider failed:',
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
  return handleAskRequest(context.request, context.env ?? {});
}

export default {
  async onRequest(context: PagesContext): Promise<Response> {
    return onRequest(context);
  },
};
