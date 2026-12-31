// What reads PDFs is started once for many. The library itself is not in here: only what is asked of it.

import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const [started, stopped]: [object[], object[]] = [[], []]
/** What each file does when it is opened, by what is in it. */
const doc = { numPages: 1, getPage: async () => page }
/** What is drawn on its page, in the order that it is, each with what goes with it. */
const drawing: [does: string, ...with: unknown[]][] = []
const page = {
  getViewport: () => ({ width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] }),
  getOperatorList: async () => ({ fnArray: drawing.map(([does]) => OPS[does]), argsArray: drawing.map(([, ...a]) => a) }),
}
/** Each of the things that a page is drawn with has a number, whichever. */
const OPS: Record<string, number> = Object.fromEntries('save restore transform setFillRGBColor setStrokeRGBColor beginText setLeading moveText setLeadingMoveText nextLine setTextMatrix setFont showText constructPath fill eoFill fillStroke eoFillStroke closeFillStroke closeEOFillStroke stroke closeStroke paintImageXObject paintInlineImageXObject paintFormXObjectBegin paintFormXObjectEnd'.split(' ').map((k, i) => [k, i]))
vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', () => ({ default: 'worker.js' }))
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  GlobalWorkerOptions: {},
  get OPS() {
    return OPS
  },
  PDFWorker: class {
    constructor() {
      started.push(this)
    }
    destroy() {
      stopped.push(this)
    }
  },
  getDocument: ({ data }: { data: Uint8Array }) => {
    const says = new TextDecoder().decode(data)
    return {
      promise: says === 'locked' ? Promise.reject(Object.assign(new Error(), { name: 'PasswordException' })) : says === 'broken' ? Promise.reject(new Error()) : Promise.resolve(doc),
      destroy: () => (says === 'stuck' ? new Promise(() => {}) : Promise.resolve()),
    }
  },
}))

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  started.length = stopped.length = 0
  vi.stubGlobal('document', { baseURI: 'https://app.example/' })
  vi.stubGlobal('fetch', async () => new Response('', { headers: { 'content-type': 'text/javascript' } }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const file = (says: string) => new Blob([says])
const quiet = (ms: number) => vi.advanceTimersByTimeAsync(ms)

const letters = (s: string, looks?: string) => [...s].map((c) => ({ unicode: c, fontChar: looks ?? c, width: 500 }))

it('gives what is on a page as it is drawn, where it is, and a tick and a cross for what they are', async () => {
  drawing.splice(0, Infinity,
    ['setFillRGBColor', '#ffffff'], ['setStrokeRGBColor', '#7f7f7f'],
    ['constructPath', OPS.fillStroke, [], [10, 700, 110, 720]], ['constructPath', OPS.stroke, [], [10, 690, 210, 690]],
    ['beginText'], ['setFont', 'F1', 10], ['setTextMatrix', [1, 0, 0, 1, 12, 704]], ['showText', letters('Hall')],
    // the figures 4 and 8 are a tick and a cross in the letters that these are drawn with
    ['setFont', 'F2', 12], ['moveText', 100, 0], ['showText', letters('4', '\u2714')], ['moveText', 20, 0], ['showText', letters('8', '\u2718')],
    // and something that was put on the page as a whole, at half its size
    ['paintFormXObjectBegin', [0.5, 0, 0, 0.5, 300, 400], null], ['beginText'], ['setFont', 'F1', 10], ['setTextMatrix', [1, 0, 0, 1, 20, 40]], ['showText', letters('Yard')], ['paintFormXObjectEnd'],
    ['beginText'], ['setFont', 'F1', 10], ['setTextMatrix', [0, 1, -1, 0, 50, 100]], ['showText', letters('Up')],
  )
  const { openPdf } = await import('./pdf')
  const pdf = await openPdf(file('one'))
  const { words, boxes, lines } = await pdf.drawn(1)
  pdf.close()
  expect(words).toEqual([
    { s: 'Hall', x: 12, y: 96, w: 20, size: 10 },
    { s: '4', x: 112, y: 96, w: 6, size: 12, tick: true },
    { s: '✗', x: 132, y: 96, w: 6, size: 12, cross: true },
    { s: 'Yard', x: 310, y: 380, w: 10, size: 5 },
    { s: 'Up', x: 50, y: 700, w: 10, size: 10, up: true },
  ])
  expect(boxes).toEqual([{ x: 10, y: 80, w: 100, h: 20, fill: '#ffffff', line: true, edge: '#7f7f7f' }])
  expect(lines).toEqual([{ x: 10, y: 110, w: 200, h: 0, ink: '#7f7f7f' }])
})

it('takes what is written with a gap in it for two things, as they are in two boxes, and a wide space for a space', async () => {
  drawing.splice(0, Infinity, ['beginText'], ['setFont', 'F1', 10], ['setTextMatrix', [1, 0, 0, 1, 12, 704]], ['showText', [...letters('Lee '), -400, ...letters('Marsh'), -6000, ...letters('Engineer'), 30, ...letters('s')]])
  const { openPdf } = await import('./pdf')
  const pdf = await openPdf(file('one'))
  const { words } = await pdf.drawn(1)
  pdf.close()
  expect(words.map((w) => [w.s, w.x, Math.round(w.w * 10) / 10])).toEqual([['Lee Marsh', 12, 49], ['Engineers', 121, 44.7]])
})

it('is started once for all that are read soon after one another, and stopped once none has been for a while', async () => {
  const { openPdf } = await import('./pdf')
  for (let i = 0; i < 3; i++) {
    ;(await openPdf(file('one'))).close()
    await quiet(5000)
  }
  const last = await openPdf(file('one'))
  await quiet(60_000)
  // one is still being looked at
  expect([started.length, stopped.length]).toEqual([1, 0])
  last.close()
  await quiet(60_000)
  expect(stopped).toEqual(started)
  ;(await openPdf(file('one'))).close()
  expect(started).toHaveLength(2)
})

it('is started afresh after one that could not be read or did not answer, and not after one with a password', async () => {
  const { openPdf } = await import('./pdf')
  await expect(openPdf(file('locked'))).rejects.toMatchObject({ password: true })
  ;(await openPdf(file('one'))).close()
  expect(started).toHaveLength(1)
  const looking = await openPdf(file('one'))
  await expect(openPdf(file('broken'))).rejects.toMatchObject({ password: false })
  // whoever is looking at another goes on with the one that they have
  expect(stopped).toEqual([])
  ;(await openPdf(file('stuck'))).close()
  expect(started).toHaveLength(2)
  looking.close()
  await quiet(3500)
  expect(stopped).toHaveLength(2)
  ;(await openPdf(file('one'))).close()
  expect(started).toHaveLength(3)
})
