import { registerServiceWorker as register } from './registerSw';

export { isBrowserOffline, OFFLINE_CHECK_UNAVAILABLE } from './offline';
export type { ServiceWorkerContainerLike, ServiceWorkerLike, ServiceWorkerRegistrationLike } from './registerSw';

/**
 * Register /sw.js and call `onUpdateAvailable` when a new version is installed
 * while an older one is already controlling the page. First installs do not
 * notify. Returns a cleanup function for React effects.
 */
export function registerServiceWorker(
  onUpdateAvailable: () => void,
  container?: Parameters<typeof register>[1],
): () => void {
  return register(onUpdateAvailable, container);
}
