// Goes in the app's service worker (vite.config.ts). A newer version of the app takes over as soon as all of it is on the
// device, so that whenever the app is opened or loaded again it is the newest. Whatever is open then goes on just as it is:
// the files of the version that it came from are kept here, beside the new ones, until the next version after it.

const OLDER = `eproject-older-${self.registration.scope}`

// What few people ever need is not put on every device with the rest of the app (globIgnores in vite.config.ts). It is kept here from the
// first time that it is fetched, so that it is there from then on with no signal.
const ONCE = `eproject-once-${self.registration.scope}`
/** What a file is called, without the mark that changes whenever what is in it does. */
const plain = (url) => new URL(url).pathname.replace(/-[\w-]{8}(?=\.\w+$)/, '')
const keepOnce = async (ask, is) => {
  const to = await caches.open(ONCE)
  for (const old of await to.keys()) if (plain(old.url) === plain(ask.url)) await to.delete(old)
  await to.put(ask, is)
}
// these two used to come with the app: they are not taken off a device that has them
const CAME = /\/(jbig2|openjpeg)\.js$/

const keepOlder = async () => {
  const name = (await caches.keys()).find((n) => n.startsWith('workbox-precache') && n.endsWith(self.registration.scope))
  if (!name) return
  const from = await caches.open(name)
  await caches.delete(OLDER)
  const to = await caches.open(OLDER)
  for (const file of await from.keys()) {
    const is = new URL(file.url).pathname.includes('/assets/') && (await from.match(file))
    if (is) await (CAME.test(plain(file.url)) ? keepOnce(file, is) : to.put(file, is))
  }
}
// with no room for them the newer version is put in all the same
self.addEventListener('install', (e) => e.waitUntil(keepOlder().catch(() => undefined)))

// a file in assets never changes: a new version of it has a new name
self.addEventListener('fetch', (e) => {
  const { origin, pathname } = new URL(e.request.url)
  if (e.request.method !== 'GET' || origin !== location.origin || !pathname.includes('/assets/')) return
  let keeping
  const fetched = async () => {
    const got = await fetch(e.request)
    // a page put up in place of a file that has gone is not that file
    if (got.status === 200 && !/html/.test(got.headers.get('content-type') ?? '')) keeping = keepOnce(e.request, got.clone()).catch(() => undefined)
    return got
  }
  const file = caches.match(e.request, { ignoreVary: true }).then((is) => is ?? fetched())
  e.respondWith(file)
  // not to be shut down before it is kept. This has to be asked for now: once the file has come it may be too late to
  e.waitUntil(file.then(() => keeping).catch(() => undefined))
})
