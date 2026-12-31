// The demo's hand on the app: it finds things on the page, goes to them, taps them and types in them, as somebody
// would. When the page is being got ready to start from a later step it does the same in no time at all.

import { create } from 'zustand'
import { useStore, type UI } from '../model/store'
import { OR } from './step'

export interface Hand {
  /** Go to something and tap it. */
  tap(at: string): Promise<void>
  /** Go to a box and type in it, in place of what was there. */
  type(at: string, words: string): Promise<void>
  /** Choose one of a drop-down. */
  choose(at: string, value: string): Promise<void>
  /** Put a file in a box that takes them, as if it had been picked from the ones on the device. */
  give(at: string, file: File): Promise<void>
  /** Bring something into view and point at it. */
  look(at: string): Promise<void>
  /** Something on the page, once it is there. */
  find(at: string): Promise<HTMLElement>
  ui(patch: Partial<UI>): void
  wait(ms: number): Promise<void>
}

/** Thrown at whatever was still being done when another step was asked for. */
export class Stopped extends Error {}

interface Pointer {
  x: number
  y: number
  /** Goes up by one at every tap, so that the mark it makes starts again. */
  taps: number
}
/** Where the hand is, for the screen to draw. Nothing: it is not on the page. */
export const usePointer = create<{ at?: Pointer }>(() => ({}))
/** Go to a place on the screen, or off it altogether. */
export const pointTo = (at: { x: number; y: number } | undefined) => usePointer.setState((s) => ({ at: at && { ...at, taps: s.at?.taps ?? 0 } }))
export const pressDown = () => usePointer.setState((s) => ({ at: s.at && { ...s.at, taps: s.at.taps + 1 } }))

/** How long the hand takes to get anywhere, in milliseconds. The same as in the styles. */
export const GLIDE = 620

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** What scrolls, of everything something may be inside. */
const SCROLLS = '.modal-body, .page, .cert-main, .inspector .body, .nav, .drawer-body, .go-list'

/** Scroll it, and only it, until something in it can be seen. */
export function bringUp(el: Element): void {
  const body = el.closest(SCROLLS)
  if (!body) return
  const r = el.getBoundingClientRect()
  const b = body.getBoundingClientRect()
  if (r.top < b.top || r.bottom > b.bottom) body.scrollTop += r.top - b.top - Math.max(8, (b.height - r.height) / 2)
}

/** Whatever on the page is asked for. `button{Send it}` is the ones with those words on them, and `.field{Name} input` what is inside those. */
function every(one: string, within: ParentNode = document): HTMLElement[] {
  const [, who, words, inside] = /^(.*?)\{(.*?)\} ?(.*)$/.exec(one) ?? ['', one, '', '']
  const all = [...within.querySelectorAll<HTMLElement>(who)].filter((el) => !words || el.textContent?.includes(words))
  return inside ? all.flatMap((el) => every(inside, el)) : all
}

/** The first of the things asked for that is on the page and can be seen, or could be with a little scrolling. */
export function seen(at: string, anywhere?: boolean): HTMLElement | undefined {
  try {
    for (const el of at.split(OR).flatMap((one) => every(one))) {
      const r = el.getBoundingClientRect()
      if (r.width <= 2 || r.height <= 2) continue
      if (anywhere) return el
      if (r.bottom <= 0 || r.right <= 0 || r.top >= window.innerHeight || r.left >= window.innerWidth) continue
      // under a sheet that has come up over it, as things are on a phone
      const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.modal')
      if (over && !over.contains(el)) continue
      return el
    }
  } catch {
    // not something that can be looked for
  }
  return undefined
}

/** Put words in a box in the way that the page hears about them, as if they had been typed. */
function fill(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
  const kind = el instanceof HTMLSelectElement ? HTMLSelectElement : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
  Object.getOwnPropertyDescriptor(kind.prototype, 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}

/**
 * A hand for one step. `quick`: nothing is shown, it is only done. `stopped` says whether another step has been
 * asked for, in which case this one goes no further.
 */
export function makeHand(quick: boolean, speed: () => number, stopped: () => boolean): Hand {
  const wait = async (ms: number) => {
    await pause(quick ? Math.min(ms, 16) : ms / speed())
    if (stopped()) throw new Stopped()
  }
  const find = async (at: string): Promise<HTMLElement> => {
    // a page may still be on its way, and the first look at anything in 3D takes the longest
    for (let left = 9000; ; left -= 40) {
      const el = seen(at, true)
      if (el) return el
      if (left <= 0) throw new Error(`Nothing on the page is ${at}`)
      await pause(40)
      if (stopped()) throw new Stopped()
    }
  }
  const go = async (at: string): Promise<HTMLElement> => {
    let el = await find(at)
    bringUp(el)
    if (quick) return el
    // what it was may have been drawn afresh by the time the hand is there
    el = seen(at) ?? el
    const r = el.getBoundingClientRect()
    pointTo({ x: r.left + Math.min(r.width / 2, 120), y: r.top + r.height / 2 })
    await wait(GLIDE + 120)
    return seen(at, true) ?? el
  }
  return {
    find,
    wait,
    ui: (patch) => useStore.getState().setUi(patch),
    look: async (at) => void (await go(at)),
    async tap(at) {
      const el = await go(at)
      if (!quick) pressDown()
      await wait(170)
      el.click()
      await wait(260)
    },
    async type(at, words) {
      const el = (await go(at)) as HTMLInputElement
      if (!quick) {
        pressDown()
        await wait(200)
        // a word at a time when there is a lot of it
        const by = Math.max(1, Math.ceil(words.length / 34))
        for (let n = by; n < words.length; n += by) {
          fill(el, words.slice(0, n))
          await wait(38)
        }
      }
      fill(el, words)
      await wait(260)
    },
    async choose(at, value) {
      const el = (await go(at)) as HTMLSelectElement
      if (!quick) pressDown()
      await wait(170)
      fill(el, value)
      await wait(260)
    },
    async give(at, file) {
      const el = (await go(at)) as HTMLInputElement
      if (!quick) pressDown()
      await wait(170)
      const x = new DataTransfer()
      x.items.add(file)
      el.files = x.files
      el.dispatchEvent(new Event('change', { bubbles: true }))
      await wait(260)
    },
  }
}

// ───────── read aloud ─────────

const talker = () => (typeof window === 'undefined' ? undefined : window.speechSynthesis)
/** Whether this device can read out what the demo says. */
export const canSpeak = () => !!talker() && typeof SpeechSynthesisUtterance !== 'undefined'

export function hush(): void {
  try {
    talker()?.cancel()
  } catch {
    // it had nothing to say
  }
}

/** Say it, and be done when it has been said, or if it cannot be. */
export function speak(words: string, rate: number): Promise<void> {
  hush()
  return new Promise((done) => {
    try {
      const u = new SpeechSynthesisUtterance(words)
      u.lang = 'en-GB'
      const voice = talker()!.getVoices().find((v) => v.lang === 'en-GB' && v.localService) ?? talker()!.getVoices().find((v) => v.lang.startsWith('en-GB'))
      if (voice) u.voice = voice
      u.rate = rate
      u.onend = u.onerror = () => done()
      talker()!.speak(u)
      // some never say that they have finished
      setTimeout(done, 4000 + words.length * 95)
    } catch {
      done()
    }
  })
}
