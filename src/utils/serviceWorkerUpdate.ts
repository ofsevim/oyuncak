export const SERVICE_WORKER_UPDATE_EVENT = 'oyuncak:sw-update-ready';

export type UpdateReadyHandler = () => void;

/**
 * Watches one registration and reports only updates to an already controlled app.
 * The first installation stays silent and becomes active on the next navigation.
 */
export function watchForServiceWorkerUpdate(
  registration: ServiceWorkerRegistration,
  hasController: () => boolean,
  onReady: UpdateReadyHandler,
): () => void {
  let observedWorker: ServiceWorker | null = null;

  const onStateChange = () => {
    if (observedWorker?.state === 'installed' && hasController()) onReady();
  };

  const onUpdateFound = () => {
    observedWorker?.removeEventListener('statechange', onStateChange);
    observedWorker = registration.installing;
    observedWorker?.addEventListener('statechange', onStateChange);
  };

  registration.addEventListener('updatefound', onUpdateFound);
  // The browser may have started the update before register() resolved.
  if (registration.installing) onUpdateFound();
  if (registration.waiting && hasController()) onReady();

  return () => {
    registration.removeEventListener('updatefound', onUpdateFound);
    observedWorker?.removeEventListener('statechange', onStateChange);
  };
}

export function requestWaitingServiceWorkerActivation(
  registration: ServiceWorkerRegistration,
): boolean {
  if (!registration.waiting) return false;
  registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  return true;
}
/** Migrate installations that registered the web worker inside Capacitor. */
export async function removeNativeWebCache(basePath: string): Promise<void> {
  if ('serviceWorker' in navigator) {
    const scope = new URL(basePath, window.location.href);
    const script = new URL('sw.js', scope).href;
    const registration = await navigator.serviceWorker.getRegistration(scope.href);
    if (registration?.scope === scope.href &&
        [registration.active, registration.waiting, registration.installing].some((worker) => worker?.scriptURL === script)) {
      await registration.unregister();
    }
  }
  if ('caches' in window) {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('oyuncak-')).map((name) => caches.delete(name)));
  }
}
