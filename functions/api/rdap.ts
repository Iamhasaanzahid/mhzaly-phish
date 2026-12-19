/**
 * Cloudflare Pages Function: GET /api/rdap?domain=example.com
 *
 * Looks up registration age directly at the registry's RDAP service:
 *   1. Fetch the IANA RDAP bootstrap file (10 minute in-memory cache).
 *   2. Pick the registry service URL for the domain's TLD.
 *   3. Request {base}domain/{domain} with a fixed User-Agent, manual
 *      redirects (never to private hosts), and a hard 4000 ms timeout.
 *
 * Browsers cannot call most RDAP servers directly because of CORS, so this
 * same-origin proxy handles it server-side. The response is always JSON:
 *   { status: 'ok', ageDays, registeredAt, registrar? }
 *   { status: 'not_available', error }   // upstream record/registration date missing
 *   { status: 'unavailable', error }     // no RDAP service for TLD, timeout, upstream failure
 */

export const RDAP_TIMEOUT_MS = 4000;
export const RDAP_BOOTSTRAP_URL = 'https://data.iana.org/rdap/dns.json';
export const RDAP_USER_AGENT = 'MHZALY-RDAP/1.0 (+https://mhzaly-phish.pages.dev)';
export const RDAP_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_REDIRECTS = 2;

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

interface BootstrapCache {
  at: number;
  services: Map<string, string> | null;
}

let bootstrapCache: BootstrapCache | null = null;
const resultCache = new Map<string, { at: number; value: RdapFunctionResponse }>();

/** Test helper: clear the bootstrap and per-domain caches. */
export function resetRdapCacheForTests(): void {
  bootstrapCache = null;
  resultCache.clear();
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

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (host === '::' || host === '::1' || host === '0.0.0.0') return true;
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) return true;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

/** Returns a normalised https URL only when it is safe to fetch server-side. */
export function safeRdapUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (isPrivateHostname(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Parse the IANA RDAP bootstrap JSON into TLD -> service base URL. */
export function parseRdapBootstrap(data: unknown): Map<string, string> | null {
  if (!data || typeof data !== 'object') return null;
  const services = (data as { services?: unknown }).services;
  if (!Array.isArray(services)) return null;
  const map = new Map<string, string>();
  for (const service of services) {
    if (!Array.isArray(service) || service.length < 2) continue;
    const tlds = service[0];
    const urls = service[1];
    if (!Array.isArray(tlds) || !Array.isArray(urls)) continue;
    let base: string | null = null;
    for (const raw of urls) {
      if (typeof raw !== 'string') continue;
      const safe = safeRdapUrl(raw);
      if (safe) {
        base = safe.endsWith('/') ? safe : `${safe}/`;
        break;
      }
    }
    if (!base) continue;
    for (const tld of tlds) {
      if (typeof tld === 'string' && tld.trim()) {
        map.set(tld.trim().toLowerCase(), base);
      }
    }
  }
  return map.size > 0 ? map : null;
}

async function fetchManual(
  fetcher: typeof fetch,
  initialUrl: string,
  signal: AbortSignal,
  maxRedirects: number,
): Promise<{ ok: true; response: Response } | { ok: false; error: string }> {
  let current = initialUrl;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const safe = safeRdapUrl(current);
    if (!safe) return { ok: false, error: 'RDAP URL is not allowed' };
    const response = await fetcher(safe, {
      method: 'GET',
      headers: {
        accept: 'application/rdap+json, application/json',
        'user-agent': RDAP_USER_AGENT,
      },
      redirect: 'manual',
      signal,
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers?.get?.('location');
      if (!location) return { ok: false, error: 'RDAP redirect has no location' };
      let next: string;
      try {
        next = new URL(location, safe).toString();
      } catch {
        return { ok: false, error: 'RDAP redirect is invalid' };
      }
      if (!safeRdapUrl(next)) return { ok: false, error: 'RDAP redirect blocked' };
      current = next;
      continue;
    }
    return { ok: true, response };
  }
  return { ok: false, error: 'RDAP too many redirects' };
}

async function loadBootstrap(
  fetcher: typeof fetch,
  signal: AbortSignal,
  now: number,
): Promise<{ ok: true; services: Map<string, string> } | { ok: false; error: string }> {
  if (bootstrapCache && now - bootstrapCache.at < RDAP_CACHE_TTL_MS) {
    return bootstrapCache.services
      ? { ok: true, services: bootstrapCache.services }
      : { ok: false, error: 'RDAP bootstrap unavailable' };
  }
  const fetched = await fetchManual(fetcher, RDAP_BOOTSTRAP_URL, signal, 0);
  if (!fetched.ok) {
    bootstrapCache = { at: now, services: null };
    return { ok: false, error: fetched.error };
  }
  const response = fetched.response;
  if (!response.ok) {
    const error = `RDAP bootstrap HTTP ${response.status}`;
    bootstrapCache = { at: now, services: null };
    return { ok: false, error };
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    bootstrapCache = { at: now, services: null };
    return { ok: false, error: 'RDAP bootstrap returned invalid JSON' };
  }
  const services = parseRdapBootstrap(data);
  if (!services) {
    bootstrapCache = { at: now, services: null };
    return { ok: false, error: 'RDAP bootstrap has no usable services' };
  }
  bootstrapCache = { at: now, services };
  return { ok: true, services };
}

function rememberResult(domain: string, value: RdapFunctionResponse, now: number): RdapFunctionResponse {
  if (value.status === 'ok' || value.status === 'not_available') {
    resultCache.set(domain, { at: now, value });
  }
  return value;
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
  const now = options.now ?? Date.now();
  const normalized = domain.trim().toLowerCase().replace(/\.$/, '');

  const cached = resultCache.get(normalized);
  if (cached && now - cached.at < RDAP_CACHE_TTL_MS) return cached.value;

  const tld = normalized.includes('.') ? normalized.slice(normalized.lastIndexOf('.') + 1) : '';
  if (!tld) return { status: 'unavailable', error: 'No RDAP service for this domain' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const bootstrap = await loadBootstrap(fetcher, controller.signal, now);
    if (!bootstrap.ok) {
      return rememberResult(normalized, { status: 'unavailable', error: bootstrap.error }, now);
    }
    const base = bootstrap.services.get(tld);
    if (!base) {
      return rememberResult(
        normalized,
        { status: 'unavailable', error: `No RDAP service for .${tld}` },
        now,
      );
    }
    const target = `${base}domain/${encodeURIComponent(normalized)}`;
    const fetched = await fetchManual(fetcher, target, controller.signal, MAX_REDIRECTS);
    if (!fetched.ok) {
      return rememberResult(normalized, { status: 'unavailable', error: fetched.error }, now);
    }
    const response = fetched.response;
    if (response.status === 404) {
      return rememberResult(
        normalized,
        { status: 'not_available', error: 'RDAP has no record for this domain' },
        now,
      );
    }
    if (!response.ok) {
      return rememberResult(
        normalized,
        { status: 'unavailable', error: `RDAP upstream HTTP ${response.status}` },
        now,
      );
    }
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return rememberResult(
        normalized,
        { status: 'unavailable', error: 'RDAP upstream returned invalid JSON' },
        now,
      );
    }
    return rememberResult(normalized, parseRdapPayload(normalized, data, now), now);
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
