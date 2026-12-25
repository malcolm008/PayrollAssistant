const SW_VERSION = "__SW_VERSION__";
const CACHE_NAME = SW_VERSION.startsWith("payroll-pwa-")
  ? SW_VERSION
  : "payroll-pwa-dev";

const STATIC_SHELL_ASSETS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/favicon-64x64.png",
  "/icons/android-chrome-192x192.png",
  "/icons/android-chrome-512x512.png",
  "/icons/android-chrome-maskable-512x512.png",
  "/icons/apple-touch-icon.png",
];

const BUILT_ASSETS = /*__BUILT_ASSETS__*/ [];

function shouldBypassCache(url) {
  if (url.origin !== self.location.origin) return true;
  if (url.pathname.startsWith("/api/")) return true;
  if (url.pathname.startsWith("/@vite/")) return true;
  if (url.pathname.startsWith("/@react-refresh")) return true;
  if (url.pathname.startsWith("/src/")) return true;
  if (url.pathname.startsWith("/node_modules/")) return true;
  return false;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urlsToCache = Array.from(
        new Set([...STATIC_SHELL_ASSETS, ...BUILT_ASSETS]),
      );
      await Promise.allSettled(
        urlsToCache.map(async (assetUrl) => {
          try {
            const response = await fetch(new Request(assetUrl, { cache: "reload" }));
            if (response && response.ok) {
              await cache.put(assetUrl, response);
            }
          } catch {
            // Skip individual failed asset so install still completes cleanly.
          }
        }),
      );

      // Activate immediately on initial install; wait for user confirmation on updates.
      if (!self.registration.active) {
        await self.skipWaiting();
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("payroll-pwa-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (shouldBypassCache(url)) return;

  // SPA navigation requests: Network-First so latest HTML loads, falling back to cached shell offline.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(CACHE_NAME);
            void cache.put("/index.html", networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cachedShell =
            (await caches.match("/index.html")) || (await caches.match("/"));
          if (cachedShell) return cachedShell;
          return new Response(
            "<!doctype html><html><body style=\"font-family:sans-serif;background:#080b0b;color:#f2f7f6;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0\"><div style=\"text-align:center;max-width:360px;padding:24px\"><h2>You are offline</h2><p style=\"color:#94a3a3;font-size:14px\">Payroll Assistant requires an internet connection to sync company records. Reconnect and try again.</p></div></body></html>",
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            },
          );
        }
      })(),
    );
    return;
  }

  // Immutable Vite-hashed bundle assets: Cache-First.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          void cache.put(request, response.clone());
        }
        return response;
      })(),
    );
    return;
  }

  // Icons, manifest, and static public files: Stale-While-Revalidate.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            void cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkPromise;
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const actionPath =
    (event.notification.data && event.notification.data.actionPath) || "/dashboard";

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          await client.focus();
          client.postMessage({
            type: "PWA_NAVIGATE",
            path: actionPath,
          });
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(actionPath);
      }
    })(),
  );
});
