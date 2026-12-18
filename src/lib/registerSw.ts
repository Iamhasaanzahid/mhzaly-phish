export interface ServiceWorkerLike extends EventTarget {
  state: string;
}

export interface ServiceWorkerRegistrationLike extends EventTarget {
  installing: ServiceWorkerLike | null;
  waiting: ServiceWorkerLike | null;
  update?: () => Promise<unknown>;
}

export interface ServiceWorkerContainerLike extends EventTarget {
  controller: unknown;
  register: (
    scriptURL: string,
    options?: { scope?: string; updateViaCache?: 'imports' | 'all' | 'none' },
  ) => Promise<ServiceWorkerRegistrationLike>;
}

/**
 * Register the app-shell service worker. A visible update toast is offered
 * only when a previous worker controlled the page (so first installs stay
 * quiet). /sw.js itself is never cached by the worker.
 */
export function registerServiceWorker(
  onUpdateAvailable: () => void,
  container?: ServiceWorkerContainerLike,
): () => void {
  const sw =
    container ??
    (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? (navigator.serviceWorker as unknown as ServiceWorkerContainerLike)
      : null);
  if (!sw) return () => {};
  // In Vite dev mode there is no built /sw.js; tests can inject a container.
  if (!container && import.meta.env.DEV) return () => {};

  let disposed = false;
  let notified = false;
  const hadController = Boolean(sw.controller);
  const offer = () => {
    if (disposed || notified) return;
    notified = true;
    onUpdateAvailable();
  };

  const onControllerChange = () => {
    if (hadController && sw.controller) offer();
  };
  sw.addEventListener('controllerchange', onControllerChange);

  const watchWorker = (worker: ServiceWorkerLike | null) => {
    if (!worker) return;
    const check = () => {
      if (worker.state === 'installed' && sw.controller) offer();
    };
    worker.addEventListener('statechange', check);
    check();
  };

  void sw
    .register('/sw.js', { scope: '/', updateViaCache: 'none' })
    .then((registration) => {
      if (disposed) return;
      if (registration.waiting && sw.controller) offer();
      watchWorker(registration.installing);
      registration.addEventListener('updatefound', () => watchWorker(registration.installing));
      if (registration.update) {
        void registration.update().catch(() => undefined);
      }
    })
    .catch(() => undefined);

  return () => {
    disposed = true;
    sw.removeEventListener('controllerchange', onControllerChange);
  };
}
