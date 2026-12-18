/**
 * Cloudflare Pages Function: GET /api/rdap?domain=example.com
 *
 * Proxies rdap.org (browsers cannot call most RDAP servers directly because
 * of CORS). Only a validated domain name is accepted, and the upstream URL is
 * always fixed to rdap.org/domain/<domain>. Every request has a hard 4000 ms
 * timeout. The response is always JSON:
 *   { status: 'ok', ageDays, registeredAt, registrar? }
 *   { status: 'not_available', error }
 *   { status: 'unavailable', error }
 */

export const RDAP_TIMEOUT_MS = 4000;
export const RDAP_UPSTREAM = 'https://rdap.org/domain/';

const DOMAIN_RE =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

export interface RdapFunctionResponse {
  status: 'ok' | 'not_available' | 'unavailable';
  ageDays?: number;
  registeredAt?: string;
  registrar?: string;
  error?: string;
}

interface PagesContext {
  request: Request;
}

function json(data: RdapFunctionResponse): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export function normalizeDomain(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const domain = raw.trim().toLowerCase().replace(/\.$/, '');
  if (!domain || !DOMAIN_RE.test(domain)) return null;
  return domain;
}

function extractRegistrar(data: Record<string, unknown>): string | undefined {
  const entities = Array.isArray(data.entities) ? data.entities : [];
  for (const entity of entities) {
    if (!entity || typeof entity !== 'object') continue;
    const record = entity as Record<string, unknown>;
    const roles = Array.isArray(record.roles) ? record.roles.map(String) : [];
    if (!roles.includes('registrar')) continue;
    const vcard = record.vcardArray;
    if (Array.isArray(vcard) && Array.isArray(vcard[1])) {
      for (const property of vcard[1] as unknown[]) {
        if (!Array.isArray(property) || property.length < 4) continue;
        const name = String(property[0] ?? '').toLowerCase();
        if ((name === 'fn' || name === 'org') && typeof property[3] === 'string' && property[3].trim()) {
          return property[3].trim();
        }
      }
    }
    if (typeof record.handle === 'string' && record.handle.trim()) return record.handle.trim();
  }
  return undefined;
}

export function parseRdapPayload(
  _domain: string,
  data: unknown,
  now = Date.now(),
): RdapFunctionResponse {
  if (!data || typeof data !== 'object') {
    return { status: 'unavailable', error: 'RDAP upstream returned invalid JSON' };
  }
  const record = data as Record<string, unknown>;
  const events = Array.isArray(record.events) ? record.events : [];
  let registeredAt: string | undefined;
  for (const event of events) {
    if (!event || typeof event !== 'object') continue;
    const item = event as Record<string, unknown>;
    const action = String(item.eventAction ?? '').toLowerCase();
    if (action === 'registration' && typeof item.eventDate === 'string') {
      registeredAt = item.eventDate;
      break;
    }
  }
  if (!registeredAt) {
    return { status: 'not_available', error: 'RDAP record has no registration event' };
  }
  const registeredMs = Date.parse(registeredAt);
  if (!Number.isFinite(registeredMs)) {
    return { status: 'not_available', error: 'RDAP registration date is invalid' };
  }
  const ageDays = Math.max(0, Math.floor((now - registeredMs) / 86_400_000));
  const registrar = extractRegistrar(record);
  return {
    status: 'ok',
    ageDays,
    registeredAt,
    ...(registrar ? { registrar } : {}),
  };
}

export async function queryRdap(
  domain: string,
  options: { fetcher?: typeof fetch; now?: number; timeoutMs?: number } = {},
): Promise<RdapFunctionResponse> {
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? RDAP_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(`${RDAP_UPSTREAM}${encodeURIComponent(domain)}`, {
      method: 'GET',
      headers: { accept: 'application/rdap+json, application/json' },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (response.status === 404) {
      return { status: 'not_available', error: 'RDAP has no record for this domain' };
    }
    if (!response.ok) {
      return { status: 'unavailable', error: `RDAP upstream HTTP ${response.status}` };
    }
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return { status: 'unavailable', error: 'RDAP upstream returned invalid JSON' };
    }
    return parseRdapPayload(domain, data, options.now ?? Date.now());
  } catch (error) {
    const name =
      error && typeof error === 'object' && 'name' in error
        ? String((error as { name?: unknown }).name ?? '')
        : '';
    return {
      status: 'unavailable',
      error: name === 'AbortError' ? `RDAP timeout after ${timeoutMs} ms` : 'RDAP upstream unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const domain = normalizeDomain(url.searchParams.get('domain'));
  if (!domain) {
    return json({ status: 'not_available', error: 'Invalid domain parameter' });
  }
  return json(await queryRdap(domain));
}

export default {
  async onRequestGet(context: PagesContext): Promise<Response> {
    return onRequestGet(context);
  },
};
