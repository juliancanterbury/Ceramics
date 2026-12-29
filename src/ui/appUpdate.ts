import { useSyncExternalStore } from 'react';

/**
 * The app opens from its offline copy, and a newer version found online then replaces that copy, along with files the open
 * page may still need, such as the 3D view. So the page has to move to the new version too: straight away if nobody has
 * touched it yet, and otherwise when they say so, as reloading loses anything not saved.
 */
let touched = false;
let ready = false;
const listeners = new Set<() => void>();

export function watchForUpdates() {
  const workers = navigator.serviceWorker;
  if (!workers) return;
  for (const event of ['pointerdown', 'keydown', 'input']) window.addEventListener(event, () => { touched = true; }, { capture: true, once: true });
  // On the very first visit the offline copy is made from this same version, so there is nothing to move to.
  let hadCopy = workers.controller !== null;
  workers.addEventListener('controllerchange', () => {
    if (!hadCopy) {
      hadCopy = true;
    } else if (!touched) {
      location.reload();
    } else {
      ready = true;
      listeners.forEach(l => l());
    }
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const useUpdateReady = () => useSyncExternalStore(subscribe, () => ready);
