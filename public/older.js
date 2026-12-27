// Goes in the app's service worker (vite.config.ts). A newer version of the app takes over as soon as all of it is on the
// device, so that whenever the app is opened or loaded again it is the newest. Whatever is open then goes on just as it is:
// the files of the version that it came from are kept here, beside the new ones, until the next version after it.

const OLDER = `eproject-older-${self.registration.scope}`

const keepOlder = async () => {
  const name = (await caches.keys()).find((n) => n.startsWith('workbox-precache') && n.endsWith(self.registration.scope))
  if (!name) return
  const from = await caches.open(name)
  await caches.delete(OLDER)
  const to = await caches.open(OLDER)
  for (const file of await from.keys()) {
    const is = new URL(file.url).pathname.includes('/assets/') && (await from.match(file))
    if (is) await to.put(file, is)
  }
}
// with no room for them the newer version is put in all the same
self.addEventListener('install', (e) => e.waitUntil(keepOlder().catch(() => undefined)))

// a file in assets never changes: a new version of it has a new name
self.addEventListener('fetch', (e) => {
  const { origin, pathname } = new URL(e.request.url)
  if (e.request.method !== 'GET' || origin !== location.origin || !pathname.includes('/assets/')) return
  e.respondWith(caches.match(e.request, { ignoreVary: true }).then((is) => is ?? fetch(e.request)))
})
