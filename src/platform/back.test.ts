// The Back of a phone, and Escape, with something open over a page: gone through with a stand-in for the browser, its list of pages and its
// keys, as there is no page here to press anything on.

import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Selection } from '../model/types'

type Key = { key: string; isTrusted: boolean; stopped?: boolean; stopImmediatePropagation(): void; stopPropagation(): void }
/** What hears of a key, or of the browser having gone to another of its pages. */
let hears: { of: string; fn: (e: never) => void }[] = []
const tell = (of: string, e: unknown) => {
  for (const x of [...hears]) if (x.of === of && !(e as Key).stopped) x.fn(e as never)
}
const key = (isTrusted: boolean): Key => ({ key: 'Escape', isTrusted, stopImmediatePropagation: function () { this.stopped = true }, stopPropagation: () => undefined })
/** The pages of the browser. It goes to one in its own time, as a real one does, and says so once it is there. */
const pages = { list: [{}] as unknown[], at: 0 }
const history = {
  pushState: (s: unknown) => {
    pages.list.length = pages.at + 1
    pages.at = pages.list.push(s) - 1
  },
  replaceState: (s: unknown) => void (pages.list[pages.at] = s),
  go: (n: number) =>
    void setTimeout(() => {
      if (!pages.list[pages.at + n]) return
      pages.at += n
      tell('popstate', { state: pages.list[pages.at] })
    }, 5),
  back: () => history.go(-1),
}

let S: typeof import('../model/store')['useStore']
let kit: typeof import('../ui/kit')
let back: typeof import('./back')
/** What each thing that is up does when it is taken away. */
let gone: (() => void)[] = []

beforeAll(async () => {
  vi.resetModules()
  // a part of the page is put up by calling it once, and says there and then what it does while it is up
  vi.doMock('react', async (real) => ({ ...(await real<typeof import('react')>()), useState: (x: unknown) => [typeof x === 'function' ? (x as () => unknown)() : x, () => undefined], useEffect: (fn: () => void | (() => void)) => void gone.push(fn() ?? (() => undefined)) }))
  const win = { history, addEventListener: (of: string, fn: (e: never) => void) => void hears.push({ of, fn }), removeEventListener: (_: string, fn: (e: never) => void) => void (hears = hears.filter((x) => x.fn !== fn)), matchMedia: () => ({ matches: false }), setTimeout, clearTimeout, innerWidth: 390, innerHeight: 664 }
  vi.stubGlobal('window', Object.assign(win, { top: win, self: win }))
  vi.stubGlobal('document', { activeElement: { dispatchEvent: (e: unknown) => tell('keydown', e) }, documentElement: { classList: { contains: () => false } }, addEventListener: () => undefined, removeEventListener: () => undefined })
  vi.stubGlobal('KeyboardEvent', class { constructor() { return key(false) } })
  S = (await import('../model/store')).useStore
  kit = await import('../ui/kit')
  back = await import('./back')
  S.setState({ ready: true })
  await S.getState().createProject('A house', true, 'house')
  back.startBack()
  await wait()
})
afterAll(() => {
  vi.doUnmock('react')
  vi.unstubAllGlobals()
})
beforeEach(async () => {
  ui({ screen: 'project', tab: 'test' })
  await wait()
})
afterEach(async () => {
  for (const fn of gone.splice(0)) fn()
  ui({ tool: 'select', selection: null, panel: 'none', operate: false, opAt: undefined, diagram: false, looking: undefined, certId: undefined, pickWall: false })
  await wait()
})

const wait = (ms = 70) => new Promise((done) => setTimeout(done, ms))
const ui = (x: object) => S.getState().setUi(x)
const at = () => S.getState().ui
/** The page that is up, and what is in the hand or picked on it. */
const now = () => [at().screen === 'project' ? at().tab : at().screen, at().tab === 'model' && at().mode !== '2d' && at().mode, at().tool !== 'select' && at().tool, at().selection && 'picked', at().panel !== 'none' && at().panel, at().operate && 'working', at().diagram && 'diagram', at().certId && 'certificate'].filter(Boolean).join(' ')
/** The Back of the phone. */
const goBack = async () => {
  history.back()
  await wait()
  return now()
}
/** Go on to another page. */
const to = async (x: object) => {
  ui(x)
  await wait()
}
/** Something put up over the page, which says by itself when it is gone. */
const put = (up: () => void) => {
  const had = gone.length
  up()
  return () => gone.splice(had).forEach((fn) => fn())
}
const socket = (i = 3): Selection => ({ t: 'point', id: S.getState().project!.points[i].id })

describe('the Back of a phone', () => {
  it('puts away what is open over a page, and only then the page', async () => {
    await to({ tab: 'circuits' })
    const said: string[] = []
    // a photo, and on top of it the drawing on it: each hears it in its turn, and never both of them
    const photo = put(() => kit.useLayer(() => (said.push('photo'), photo())))
    const marks = put(() => kit.useLayer(() => (said.push('marks'), marks())))
    expect([await goBack(), said, kit.dialogOpen()]).toEqual(['circuits', ['marks'], true])
    expect([await goBack(), said, kit.dialogOpen()]).toEqual(['circuits', ['marks', 'photo'], false])
    expect(await goBack()).toBe('test')
  })

  it('puts away what is no dialog as well: the AI over the page, the map made big', async () => {
    await to({ tab: 'circuits' })
    const said: string[] = []
    const ai = put(() => kit.useOver(() => (said.push('put away'), ai())))
    const list = put(() => kit.useOver(() => (said.push('back to the chat'), list())))
    expect(kit.dialogOpen()).toBe(false)
    expect([await goBack(), said]).toEqual(['circuits', ['back to the chat']])
    expect([await goBack(), said]).toEqual(['circuits', ['back to the chat', 'put away']])
    expect(await goBack()).toBe('test')
    // beside the page it is no part of it
    await to({ tab: 'circuits' })
    put(() => kit.useOver(undefined))
    expect(await goBack()).toBe('test')
  })

  it('goes on from a page that was all in what it put away, and does not come round to it again', async () => {
    // Quick fill of a certificate is over the whole of the page, and is the page as well
    await to({ tab: 'certs' })
    await to({ certId: 'one' })
    put(() => kit.useLayer(() => (ui({ certId: undefined }), gone.splice(0).forEach((fn) => fn()))))
    expect(now()).toBe('certs certificate')
    expect(await goBack()).toBe('certs')
    expect(await goBack()).toBe('test')
    // and forward again to where it was, which is still there to be gone to
    history.go(1)
    await wait()
    expect(now()).toBe('certs')
  })

  it('goes on from it as well where the page before was another one', async () => {
    await to({ tab: 'certs', certId: 'one' })
    put(() => kit.useLayer(() => (ui({ certId: undefined }), gone.splice(0).forEach((fn) => fn()))))
    expect(await goBack()).toBe('certs')
    expect(await goBack()).toBe('test')
  })

  it('puts down what is in the hand and lets go of what is picked, before it leaves the drawing', async () => {
    await to({ tab: 'model', mode: '2d' })
    for (const [x, is] of [
      [{ selection: socket() }, 'model picked'],
      [{ tool: 'wall' }, 'model wall'],
      [{ operate: true }, 'model working'],
      [{ panel: 'layers' }, 'model layers'],
      [{ diagram: true }, 'model diagram'],
      [{ panel: 'things' }, 'model things'],
    ] as const) {
      ui(x)
      expect(now()).toBe(is)
      expect(await goBack()).toBe('model')
    }
    ui({ selection: socket(), panel: 'layers' })
    expect([await goBack(), await goBack(), await goBack()]).toEqual(['model picked', 'model', 'test'])
  })

  it('goes from walking to 3D, to the plan and to the page before, with nothing else open', async () => {
    await to({ tab: 'model', mode: '2d' })
    await to({ mode: '3d' })
    await to({ mode: 'walk' })
    expect(now()).toBe('model walk')
    expect([await goBack(), await goBack(), await goBack()]).toEqual(['model 3d', 'model', 'test'])
  })

  it('leaves what somebody came for as it is: that goes with the page', async () => {
    const start = at().tab
    // to one in a list, to the wall that a board is to go on, and to a circuit drawn out
    for (const x of [{ selection: socket() }, { tool: 'board' }, { diagram: true }, { operate: true }]) {
      await to({ tab: 'model', mode: '2d', ...x })
      expect((await goBack()).split(' ')[0]).toBe(start)
      ui({ tool: 'select', selection: null, diagram: false, operate: false })
    }
    // but not another that was picked once there
    await to({ tab: 'model', mode: '2d', selection: socket() })
    ui({ selection: socket(4) })
    expect([await goBack(), await goBack()]).toEqual(['model', start])
  })

  it('is out of the way round what has been pointed out, wherever that has got to', async () => {
    await to({ tab: 'notes' })
    await to({ tab: 'model', mode: '2d', selection: socket(), looking: { stops: [['a'], ['b']], i: 0 } })
    ui({ selection: socket(4), looking: { stops: [['a'], ['b']], i: 1 } })
    expect((await goBack()).split(' ')[0]).toBe('notes')
  })
})

describe('Escape', () => {
  it('is heard wherever the typing is, by the topmost of what is open and by nothing else', () => {
    const said: string[] = []
    const under = put(() => kit.useLayer(() => said.push('under')))
    const over = put(() => kit.useLayer((e) => said.push(e.isTrusted ? 'pressed' : 'gone back')))
    tell('keydown', key(true))
    tell('keydown', key(false))
    over()
    tell('keydown', key(true))
    under()
    tell('keydown', key(true))
    expect(said).toEqual(['pressed', 'gone back', 'under'])
  })

  it('goes through what is on the drawing as Back does, and lets go of what somebody came for as well', async () => {
    await to({ tab: 'model', mode: '2d', selection: socket(), tool: 'wall' })
    back.nextOnDrawing()!()
    expect(now()).toBe('model picked')
    back.nextOnDrawing()!()
    expect(now()).toBe('model')
    expect(back.nextOnDrawing()).toBeUndefined()
  })

  it('and Back are heard by everything that lies over a page', () => {
    const times = (file: string, what: RegExp) => readFileSync(new URL(file, import.meta.url), 'utf8').match(what)?.length ?? 0
    // the photo, and the drawing on it
    expect(times('../features/Photos.tsx', /useLayer\(\(/g)).toBe(2)
    expect(times('../features/Find.tsx', /useLayer\(\(/g)).toBe(1)
    expect(times('../three/MiniMap.tsx', /useOver\(/g)).toBe(1)
    expect(times('../three/View3D.tsx', /useOver\(/g)).toBe(1)
    // the chat's panel is the same on both sides of the app, and each says what hears Back for it
    expect(times('../ai/Panel.tsx', /useBack\(/g)).toBe(1)
    expect(times('../ai/Chat.tsx', /useBack: useOver,/g)).toBe(1)
    expect(times('../features/ModelTab.tsx', /overPage\(\) \?\? nextOnDrawing\(\)/g)).toBe(1)
  })
})
