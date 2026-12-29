/*
 * Service Worker для GitHub Pages.
 * Кэширует оболочку приложения и успешные ответы GitHub Contents API.
 * Само приложение и API работают без собственного сервера/бэкенда.
 */

const CACHE_NAME = "lecture-library-v1";
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
].map((path) => new URL(path, self.registration.scope).href);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("lecture-library-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isGitHubContentsApi = url.hostname === "api.github.com" && url.pathname.includes("/contents/");
  const isSameOrigin = url.origin === self.location.origin;

  // GitHub API: сначала сеть, при отсутствии интернета — последняя сохранённая версия списка.
  if (isGitHubContentsApi) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cachedResponse = await cache.match(request);
      try {
        const networkResponse = await fetch(request);
        if (networkResponse.ok) {
          await cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      } catch (error) {
        if (cachedResponse) return cachedResponse;
        return new Response(
          JSON.stringify({ message: "Нет подключения к интернету, а сохранённый список лекций отсутствует." }),
          { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } }
        );
      }
    })());
    return;
  }

  if (!isSameOrigin) return;

  // Навигация: сеть в приоритете, сохранённая главная страница — как офлайн-резерв.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const networkResponse = await fetch(request);
        if (networkResponse.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(new URL("./index.html", self.registration.scope).href, networkResponse.clone());
        }
        return networkResponse;
      } catch (error) {
        return (await caches.match(new URL("./index.html", self.registration.scope).href)) || (await caches.match(new URL("./", self.registration.scope).href));
      }
    })());
    return;
  }

  // Статические файлы приложения: сначала кэш, затем сеть.
  event.respondWith((async () => {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) return cachedResponse;

    try {
      const networkResponse = await fetch(request);
      if (networkResponse.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    } catch (error) {
      return new Response("Ресурс недоступен без подключения к интернету.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});
