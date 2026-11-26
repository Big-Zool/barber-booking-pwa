/// <reference lib="webworker" />
// Offline worker: precaches the app shell and fonts; data goes to the network first.
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { clientsClaim } from 'workbox-core';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] };

self.skipWaiting();
clientsClaim();

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// SPA: every navigation gets the cached shell
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')));

// public catalogue reads (services, hours, settings): network first, cached copy offline
const PUBLIC_REST = /\/rest\/v1\/(services|hours|settings)(\?|$)/;
registerRoute(
  ({ url }) => url.hostname.endsWith('.supabase.co') && PUBLIC_REST.test(url.pathname + url.search),
  new NetworkFirst({
    cacheName: 'public-data',
    networkTimeoutSeconds: 4,
    plugins: [new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 7 * 86_400 })],
  }),
);

// everything else on Supabase (auth, bookings, functions) is personal: network only, never stored
registerRoute(({ url }) => url.hostname.endsWith('.supabase.co'), new NetworkOnly());
registerRoute(({ url }) => url.hostname.endsWith('.supabase.co'), new NetworkOnly(), 'POST');

registerRoute(
  ({ request, url }) => request.destination === 'image' && url.origin === self.location.origin,
  new StaleWhileRevalidate({ cacheName: 'images', plugins: [new ExpirationPlugin({ maxEntries: 30 })] }),
);
