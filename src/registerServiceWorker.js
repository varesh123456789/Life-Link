/**
 * LifeLink PWA Service Worker Registration
 */
export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  // Never keep a service worker active on local Vite dev server (prevents /@react-refresh & /src/* interception bugs)
  if (import.meta.env.DEV) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => reg.unregister());
    }).catch(() => {});
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        console.log('[LifeLink PWA] Service Worker registered with scope:', registration.scope);

        registration.onupdatefound = () => {
          const installingWorker = registration.installing;
          if (installingWorker == null) return;
          installingWorker.onstatechange = () => {
            if (installingWorker.state === 'installed') {
              if (navigator.serviceWorker.controller) {
                console.log('[LifeLink PWA] New content available; please refresh.');
              } else {
                console.log('[LifeLink PWA] Content cached for offline use.');
              }
            }
          };
        };
      })
      .catch((error) => {
        console.error('[LifeLink PWA] Service Worker registration failed:', error);
      });
  });
}

