/** True only when the browser explicitly reports that it is offline. */
export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export const OFFLINE_CHECK_UNAVAILABLE = 'Offline — check unavailable';
