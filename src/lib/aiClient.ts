import { AI_CONSENT_STORAGE_KEY, sanitizeAiOutput, type AiExplainRequest } from './ai';
import { getBrowserStorage, readStorage, writeStorage } from './storage';

let statusCache: Promise<boolean> | null = null;

/** Test helper: clear the cached capability check. */
export function resetAiStatusCacheForTests(): void {
  statusCache = null;
}

/** Ask the same-origin status endpoint whether the AI button should be shown. */
export function checkAiAvailable(fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!statusCache) {
    statusCache = (async () => {
      try {
        const response = await fetcher('/api/ai-status', {
          method: 'GET',
          headers: { accept: 'application/json' },
          cache: 'no-store',
        });
        if (!response.ok) return false;
        const data: unknown = await response.json();
        return Boolean(
          data &&
            typeof data === 'object' &&
            (data as { enabled?: unknown }).enabled === true,
        );
      } catch {
        return false;
      }
    })();
  }
  return statusCache;
}

export function hasAiConsent(): boolean {
  return readStorage(getBrowserStorage(), AI_CONSENT_STORAGE_KEY) === '1';
}

export function rememberAiConsent(): boolean {
  return writeStorage(getBrowserStorage(), AI_CONSENT_STORAGE_KEY, '1');
}

export type AiClientResult = { ok: true; explanation: string } | { ok: false };

/** POST only the structured findings payload and sanitize the model text again. */
export async function requestAiExplanation(
  payload: AiExplainRequest,
  fetcher: typeof fetch = fetch,
  timeoutMs = 10_000,
): Promise<AiClientResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher('/api/explain', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false };
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object') return { ok: false };
    const record = data as { status?: unknown; explanation?: unknown };
    if (record.status !== 'ok' || typeof record.explanation !== 'string') return { ok: false };
    const explanation = sanitizeAiOutput(record.explanation);
    if (!explanation) return { ok: false };
    return { ok: true, explanation };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}
