import assert from 'node:assert/strict';
import { loadTsModule } from './helpers/load-ts-module.mjs';

class FakeWorker extends EventTarget {
  state = 'installing';
  messages = [];

  postMessage(message) {
    this.messages.push(message);
  }
}

class FakeRegistration extends EventTarget {
  installing = null;
  waiting = null;
}

export async function run() {
  const {
    watchForServiceWorkerUpdate,
    requestWaitingServiceWorkerActivation,
    removeNativeWebCache,
  } = await loadTsModule('src/utils/serviceWorkerUpdate.ts');

  const registration = new FakeRegistration();
  let controlled = false;
  let readyCount = 0;
  const stop = watchForServiceWorkerUpdate(
    registration,
    () => controlled,
    () => { readyCount += 1; },
  );

  const firstInstall = new FakeWorker();
  registration.installing = firstInstall;
  registration.dispatchEvent(new Event('updatefound'));
  firstInstall.state = 'installed';
  firstInstall.dispatchEvent(new Event('statechange'));
  assert.equal(readyCount, 0, 'ilk kurulum güncelleme bildirimi göstermemeli');

  controlled = true;
  const update = new FakeWorker();
  registration.installing = update;
  registration.dispatchEvent(new Event('updatefound'));
  update.state = 'installed';
  update.dispatchEvent(new Event('statechange'));
  assert.equal(readyCount, 1, 'mevcut uygulama güncellemesi bildirilmelidir');

  registration.waiting = update;
  assert.equal(requestWaitingServiceWorkerActivation(registration), true);
  assert.deepEqual(update.messages, [{ type: 'SKIP_WAITING' }]);

  stop();

  const inProgress = new FakeRegistration();
  inProgress.installing = new FakeWorker();
  const stopWatching = watchForServiceWorkerUpdate(inProgress, () => true, () => { readyCount++; });
  inProgress.installing.state = 'installed';
  inProgress.installing.dispatchEvent(new Event('statechange'));
  assert.equal(readyCount, 2, 'An update already installing when the page opens must still trigger the prompt');
  stopWatching();

  const descriptors = ['navigator', 'window', 'caches'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const removed = [];
  let unregistered = 0;
  const registrationInfo = {
    scope: 'https://localhost/',
    active: { scriptURL: 'https://localhost/sw.js' },
    unregister: async () => { unregistered++; },
  };
  try {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { serviceWorker: { getRegistration: async () => registrationInfo } },
    });
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { location: { href: 'https://localhost/games' }, caches: {} } });
    Object.defineProperty(globalThis, 'caches', { configurable: true, value: {
      keys: async () => ['oyuncak-v1', 'other-app-v1'],
      delete: async (name) => { removed.push(name); },
    } });
    await removeNativeWebCache('/');
    assert.equal(unregistered, 1);
    assert.deepEqual(removed, ['oyuncak-v1']);
    registrationInfo.active.scriptURL = 'https://localhost/other.js';
    await removeNativeWebCache('/');
    assert.equal(unregistered, 1);
  } finally {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

export default run;
