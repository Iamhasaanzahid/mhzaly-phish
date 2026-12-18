import { checkSameOrigin, isAiEnabled, type ExplainEnv } from './explain';

interface PagesContext {
  request: Request;
  env?: ExplainEnv;
}

const HEADERS: Record<string, string> = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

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

function handleStatus(context: PagesContext): Response {
  const request = context.request;
  const originCheck = checkSameOrigin(request);
  if (!originCheck.allowed) {
    return new Response(JSON.stringify({ error: 'Cross-origin requests are not allowed' }), {
      status: 403,
      headers: HEADERS,
    });
  }
  const method = request.method.toUpperCase();
  if (method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...HEADERS, allow: 'GET' },
    });
  }
  return respond(isAiEnabled(context.env ?? {}, request), originCheck.origin);
}

export default {
  async onRequest(context: PagesContext): Promise<Response> {
    return handleStatus(context);
  },
};
