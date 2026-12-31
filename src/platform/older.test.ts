/// <reference types="node" />
// What the app keeps on the device for when there is no signal, over and above what is put there with each version of it.
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'

const HERE = 'https://app.example/'
const at = (name: string) => `${HERE}assets/${name}`
const code = readFileSync('public/older.js', 'utf8')

/** What the script does with a file that is asked for. */
interface Ask {
  request: Request
  respondWith: (is: Promise<Response>) => void
  waitUntil: (work: Promise<unknown>) => void
}

/** A device: what it has kept, under the names it is kept under. */
let kept: Map<string, Map<string, Response>>
let asked: string[]
let signal: boolean
let answer: (url: string) => Response
let on: Record<string, (e: Ask) => void>

beforeEach(() => {
  kept = new Map()
  asked = []
  signal = true
  answer = () => new Response('the file', { headers: { 'content-type': 'text/javascript' } })
  on = {}
  const open = (name: string) => {
    if (!kept.has(name)) kept.set(name, new Map())
    const files = kept.get(name)!
    return {
      keys: () => Promise.resolve([...files.keys()].map((url) => ({ url }))),
      match: (ask: { url: string }) => Promise.resolve(files.get(ask.url)?.clone()),
      put: (ask: { url: string }, is: Response) => Promise.resolve(void files.set(ask.url, is)),
      delete: (ask: { url: string }) => Promise.resolve(files.delete(ask.url)),
    }
  }
  const caches = {
    open: (name: string) => Promise.resolve(open(name)),
    keys: () => Promise.resolve([...kept.keys()]),
    delete: (name: string) => Promise.resolve(kept.delete(name)),
    match: (ask: Request) => Promise.resolve([...kept.values()].map((m) => m.get(ask.url)).find(Boolean)?.clone()),
  }
  const self = { registration: { scope: HERE }, addEventListener: (what: string, go: (e: Ask) => void) => (on[what] = go) }
  const fetch = (ask: Request) => {
    asked.push(ask.url)
    return signal ? Promise.resolve(answer(ask.url)) : Promise.reject(new TypeError('Failed to fetch'))
  }
  // the browser runs it as a script of its own, with these in it
  new Function('self', 'caches', 'fetch', 'location', code)(self, caches, fetch, { origin: new URL(HERE).origin })
})

/** Ask for a file as the page does. Undefined: the script has nothing to do with it. */
async function get(url: string, method = 'GET'): Promise<string | undefined> {
  let is: Promise<Response> | undefined
  let over = false
  const work: Promise<unknown>[] = []
  const wait = (x: Promise<unknown>) => {
    // to be left running has to be asked for while the script is being told of the file, or it may be turned down
    if (over) throw new Error('InvalidStateError')
    work.push(x)
  }
  on.fetch({ request: new Request(url, { method }), respondWith: (x) => (is = x), waitUntil: wait })
  over = true
  const got = await is
  await Promise.all(work)
  return got?.text()
}

describe('a file that is not put on every device', () => {
  it('is there with no signal once it has been fetched', async () => {
    expect(await get(at('openjpeg-AbCd-_12.js'))).toBe('the file')
    signal = false
    expect(await get(at('openjpeg-AbCd-_12.js'))).toBe('the file')
    expect(asked).toEqual([at('openjpeg-AbCd-_12.js')])
  })

  it('takes the place of the one before it, and of nothing else', async () => {
    await get(at('openjpeg-AAAAAAAA.js'))
    await get(at('jbig2-AAAAAAAA.js'))
    await get(at('openjpeg-BBBBBBB-.js'))
    expect([...kept.get(`eproject-once-${HERE}`)!.keys()]).toEqual([at('jbig2-AAAAAAAA.js'), at('openjpeg-BBBBBBB-.js')])
  })

  it('is not taken from a page that says there is no such file', async () => {
    answer = () => new Response('<p>Not here', { status: 404, headers: { 'content-type': 'text/html' } })
    await get(at('openjpeg-AAAAAAAA.js'))
    answer = () => new Response('<p>The app', { headers: { 'content-type': 'text/html; charset=utf-8' } })
    await get(at('openjpeg-AAAAAAAA.js'))
    answer = () => new Response('the file', { headers: { 'content-type': 'text/javascript' } })
    expect(await get(at('openjpeg-AAAAAAAA.js'))).toBe('the file')
  })

  it('says so when there is no signal and it has never been fetched', async () => {
    signal = false
    await expect(get(at('openjpeg-AAAAAAAA.js'))).rejects.toThrow('Failed to fetch')
  })
})

describe('everything else', () => {
  it('that the app put on the device is not asked for again', async () => {
    kept.set(`workbox-precache-v2-${HERE}`, new Map([[at('App-AAAAAAAA.js'), new Response('the app')]]))
    expect(await get(at('App-AAAAAAAA.js'))).toBe('the app')
    expect(asked).toEqual([])
  })

  it('that is not one of its own files is left alone', async () => {
    expect(await get(`${HERE}index.html`)).toBeUndefined()
    expect(await get('https://other.example/assets/a-AAAAAAAA.js')).toBeUndefined()
    expect(await get(at('App-AAAAAAAA.js'), 'POST')).toBeUndefined()
    expect(asked).toEqual([])
  })

  it('from the version before stays for whatever is open, once a newer one is put in', async () => {
    kept.set(`workbox-precache-v2-${HERE}`, new Map([[at('App-AAAAAAAA.js'), new Response('the old app')], [`${HERE}index.html`, new Response('page')]]))
    await get(at('openjpeg-AAAAAAAA.js'))
    const work: Promise<unknown>[] = []
    on.install({ waitUntil: (x: Promise<unknown>) => work.push(x) } as unknown as Ask)
    await Promise.all(work)
    expect([...kept.get(`eproject-older-${HERE}`)!.keys()]).toEqual([at('App-AAAAAAAA.js')])
    expect([...kept.get(`eproject-once-${HERE}`)!.keys()]).toEqual([at('openjpeg-AAAAAAAA.js')])
  })

  it('is not taken off a device that has it, now that it does not come with the app', async () => {
    kept.set(`workbox-precache-v2-${HERE}`, new Map([at('App-AAAAAAAA.js'), at('jbig2-AAAAAAAA.js'), at('openjpeg-AAAAAAAA.js')].map((x) => [x, new Response('the file')])))
    const version = async () => {
      const work: Promise<unknown>[] = []
      on.install({ waitUntil: (x: Promise<unknown>) => work.push(x) } as unknown as Ask)
      await Promise.all(work)
    }
    await version()
    // the next version of the app, and the one after it, do not have them
    kept.set(`workbox-precache-v2-${HERE}`, new Map([[at('App-BBBBBBBB.js'), new Response('the file')]]))
    await version()
    signal = false
    expect(await get(at('openjpeg-AAAAAAAA.js'))).toBe('the file')
    expect(await get(at('jbig2-AAAAAAAA.js'))).toBe('the file')
  })
})
