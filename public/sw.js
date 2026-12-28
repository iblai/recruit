/**
 * Finder's service worker (nat-16, nat-18), registered by the SDK's ServiceWorkerProvider.
 *
 * - In a browser it stays out of the way.
 * - In the shell, a page the network can't answer gets "You’re offline" in finder's words (posted
 *   by the app) with Try again, and a request 503. The words, and that this is the shell, are kept,
 *   so a worker started offline (a cold start) still has them.
 * - A new version waits: the SDK checks hourly and offers Update, whose SKIP_WAITING takes it.
 */

const CACHE_VERSION = "v1";
const CACHE_NAME = `finder-cache-${CACHE_VERSION}`;
// Any cache this worker made, whatever the app was called then.
const OURS = /^[a-z]+-cache-/;
// What the app said that must outlive this worker.
const COPY_URL = "/__finder-offline-copy";
const SHELL_URL = "/__finder-in-shell";

let isTauri = false;
let copy = null;

const kept = (url) =>
  caches
    .open(CACHE_NAME)
    .then((cache) => cache.match(url))
    .then((found) => (found ? found.json() : null));
const keep = (url, value) =>
  caches.open(CACHE_NAME).then((cache) => cache.put(url, new Response(JSON.stringify(value))));

// Whether this is the shell, as last said; a message since then wins.
let heard = false;
let starting = true;
const started = kept(SHELL_URL)
  .then((shell) => {
    if (!heard) isTauri = shell === true;
  })
  .catch(() => {})
  .then(() => {
    starting = false;
  });

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => OURS.test(name) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** The offline page's words: posted by the app, else the ones it kept. */
async function offlineCopy() {
  copy ??= await kept(COPY_URL);
  return copy;
}

const escape = (text) =>
  String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function offlinePage() {
  const words = await offlineCopy();
  // Before the app ever posted its words there are none to show but the status.
  if (!words) return new Response("", { status: 503 });
  return new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escape(words.title)}</title>` +
      `<meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<style>body{font-family:system-ui,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;background:#fafbfc;color:#111827}` +
      `main{text-align:center;padding:2rem}h1{font-size:1.25rem;margin:0 0 .5rem}p{color:#4b5563;margin:0 0 1.5rem}` +
      `button{background:#fff;color:#111827;border:1px solid #d1d5db;padding:.5rem 1rem;border-radius:.5rem;font:inherit;cursor:pointer}</style>` +
      `</head><body><main><h1>${escape(words.title)}</h1><p>${escape(words.body)}</p>` +
      `<button type="button" onclick="location.reload()">${escape(words.retry)}</button></main></body></html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

/** In the shell: the network, else the offline page for a page and 503 for a request. */
async function inShell(request) {
  try {
    return await fetch(request);
  } catch {
    const page =
      request.mode === "navigate" || (request.headers.get("accept") || "").includes("text/html");
    return page ? offlinePage() : new Response("", { status: 503 });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith("http")) return;
  // A browser, once known: the network as usual.
  if (!starting && !isTauri) return;
  event.respondWith(started.then(() => (isTauri ? inShell(request) : fetch(request))));
});

self.addEventListener("message", (event) => {
  const { type, data, copy: words } = event.data || {};
  // SET_OFFLINE needs no answer: whether the network answers is what counts.
  switch (type) {
    case "SET_TAURI":
      heard = true;
      isTauri = !!data;
      event.waitUntil(keep(SHELL_URL, isTauri));
      break;
    case "SET_COPY":
      if (words && words.title && words.body && words.retry) {
        copy = words;
        event.waitUntil(keep(COPY_URL, words));
      }
      break;
    case "SKIP_WAITING":
      self.skipWaiting();
      break;
    case "CLEAR_CACHE":
      event.waitUntil(
        caches
          .keys()
          .then((names) =>
            Promise.all(
              names.filter((n) => OURS.test(n)).map((n) => caches.delete(n)),
            ),
          ),
      );
      break;
  }
});
