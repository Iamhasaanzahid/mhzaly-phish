import { AI_FAILURE_MESSAGE, AI_MAX_BODY_BYTES } from '../../src/lib/ai';
import {
  checkAiStatusRateLimit,
  checkSameOrigin,
  isAiEnabled,
  readLimitedBody,
  type ExplainEnv,
} from './explain';

interface PagesContext {
  request: Request;
  env?: ExplainEnv;
}

export interface AiStatusOptions {
  now?: number;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
}

const HEADERS: Record<string, string> = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

function errorResponse(
  status: number,
  data: Record<string, unknown>,
  origin: string | null,
  extra: Record<string, string> = {},
): Response {
  const headers: Record<string, string> = { ...HEADERS, ...extra };
  if (origin) {
    headers['access-control-allow-origin'] = origin;
    headers['vary'] = 'Origin';
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function respond(enabled: boolean, origin: string | null): Response {
  const headers: Record<string, string> = { ...HEADERS };
  if (origin) {
    headers['access-control-allow-origin'] = origin;
    headers['vary'] = 'Origin';
  }
  return new Response(JSON.stringify({ enabled }), { status: 200, headers });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleStatus(context);
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleStatus(context);
}

export async function handleStatus(
  context: PagesContext,
  options: AiStatusOptions = {},
): Promise<Response> {
  const request = context.request;
  const originCheck = checkSameOrigin(request);
  if (!originCheck.allowed) {
    return errorResponse(403, { error: 'Cross-origin requests are not allowed' }, null);
  }

  const declaredLength = request.headers.get('content-length');
  if (declaredLength !== null) {
    const declared = Number(declaredLength);
    if (!Number.isFinite(declared) || declared < 0 || declared > AI_MAX_BODY_BYTES) {
      return errorResponse(
        413,
        { status: 'error', code: 'payload_too_large', error: 'Body must be at most 4 KB' },
        originCheck.origin,
      );
    }
  }
  if (request.body) {
    const body = await readLimitedBody(request, AI_MAX_BODY_BYTES);
    if (!body.ok) {
      return errorResponse(
        413,
        { status: 'error', code: 'payload_too_large', error: 'Body must be at most 4 KB' },
        originCheck.origin,
      );
    }
  }

  const method = request.method.toUpperCase();
  if (method !== 'GET') {
    return errorResponse(405, { error: 'Method not allowed' }, null, { allow: 'GET' });
  }

  const rate = checkAiStatusRateLimit(
    request,
    options.now ?? Date.now(),
    options.rateLimitMax,
    options.rateLimitWindowMs,
  );
  if (!rate.allowed) {
    return errorResponse(
      429,
      { status: 'error', code: 'rate_limited', error: AI_FAILURE_MESSAGE },
      originCheck.origin,
      { 'retry-after': String(rate.retryAfterSeconds ?? 60) },
    );
  }

  return respond(isAiEnabled(context.env ?? {}, request), originCheck.origin);
}

export default {
  async onRequest(context: PagesContext): Promise<Response> {
    return handleStatus(context);
  },
};
