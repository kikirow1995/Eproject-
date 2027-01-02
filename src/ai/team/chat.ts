// The chat with the AI on the Certiphase side: what the engine (../engine.ts) does not know of itself. What goes with what somebody says
// is the day, who they are and what is on their screen there. What Claude wants done is done there as well, by the section itself
// (../../certiphase/ai), on the sign-in of whoever asked. Here it is given what it needs from the rest of the app: the pictures
// that were sent, and a way to look at others; and here is kept what was done for each thing asked, to be taken back in one go.

import { doing, type Lot, type Means, run, says, takeBack } from '../../certiphase/ai'
import { isHere, say } from '../../certiphase/ui/nav'
import { useAccount } from '../../account/state'
import { toCertiphase } from '../../account/Sides'
import { useStore } from '../../model/store'
import { holdsPdf, openPdf } from '../../platform/pdf'
import { readPicture } from '../../platform/pictures'
import { type Call, type Desk, engineOf, type Run, type Told } from '../engine'
import { holdingOf, pictureFor, SIDE } from '../holding'
import { type Frame, loaded, sheetsOf } from '../sheet'
import { besidePage } from '../state'
import { workSum } from '../sums'
import { lookForTeamAi } from './ask'
import { openTeamAi, stripTeamAi, useTeamAi } from './state'

const ai = () => useTeamAi.getState()
const set = useTeamAi.setState

/** Whoever works for the company may have nothing but this, and then there is nowhere else that anything could be said to them. */
const tell = (words: string, press?: { name: string; act: () => void }): void => {
  const { role } = useAccount.getState().me ?? {}
  if (isHere() || role === 'employee') say(words, press)
  else if (press) useStore.getState().toastWith(words, { label: press.name, run: press.act })
  else useStore.getState().toast(words)
}

export const holding = holdingOf({ store: useTeamAi, side: 'certiphase', keys: { draft: 'cp-ai-draft', sent: 'cp-ai-sent' }, pdf: 'page', toast: (words) => tell(words) })

// ───────────────────────── what was done for each thing asked ─────────────────────────

/** The last of them last. They are only here for as long as the app is open: after that each is put right by hand. */
const lots: Lot[] = []
const KEEPS = 30
useAccount.subscribe((s, was) => void (s.me?.id !== was.me?.id && lots.splice(0)))
/** What they have taken back with the button, for Claude to be told of with the next thing they say. */
let took: string | undefined

const lotOf = (): Lot | undefined => ai().turn?.before as Lot | undefined
/** Whether all that was done for the last thing asked can be taken back in one go. */
export const canUndo = (): boolean => {
  const { turn } = ai()
  return !!turn?.made && !turn.mixed && !!lotOf()?.done.length && !engine.atWork()
}
/** All of it taken back. */
export async function undoAll(): Promise<void> {
  const lot = lotOf()
  if (!canUndo() || !lot) return
  const was = lot.done.map((x) => x.did).join('; ')
  const told = await takeBack([lot])
  set((s) => ({ turn: s.turn && { ...s.turn, steps: 0, made: false } }))
  took = `${was}${told.not ? ` (but not all of it could be: ${told.not.join(' ')})` : ''}`
  tell(told.not ? `Some of it could not be taken back. ${told.not.join(' ')}` : 'All that the AI did has been taken back.')
}

// ───────────────────────── what it is given to do it with ─────────────────────────

/** How many go by themselves, as large as they can be read. More than that share a sheet. */
const APART = 4
/** The pages of a PDF that are looked at. */
const PAGES = 4
async function look(of: readonly { blob: Blob; says: string }[]): Promise<{ data: string }[]> {
  const few = of.length <= APART
  const pics: { says: string; data: string; w: number; h: number }[] = []
  for (const x of of) {
    if (!(await holdsPdf(x.blob))) {
      pics.push({ says: x.says, ...(await readPicture(x.blob, few ? SIDE.photo : 760, 0.82)) })
      continue
    }
    const doc = await openPdf(x.blob)
    try {
      const n = Math.min(doc.pages, few ? PAGES : 1)
      for (let i = 1; i <= n; i++) pics.push({ says: n > 1 ? `${x.says}, page ${i}` : x.says, ...(await doc.page(i, few ? SIDE.photo : 760)) })
    } finally {
      doc.close()
    }
  }
  if (pics.length <= APART) return pics.map(({ data }) => ({ data }))
  const frames: Frame[] = []
  for (const { says: name, data, w, h } of pics) frames.push({ says: name, pic: { of: await loaded(data), w, h } })
  return sheetsOf(frames).slice(0, APART)
}
const means: Means = {
  sent: () => holding.sentLately(),
  async file(key) {
    const data = await pictureFor(key)
    return data ? (await fetch(data)).blob() : undefined
  },
  look,
  // there is not the room for both of them, and what has been opened is to be seen
  aside: () => void (besidePage() || stripTeamAi()),
}

// ───────────────────────── one thing done ─────────────────────────

const SUMS = 'work_out'
async function doIt(r: Run<object>, c: Call): Promise<Told> {
  if (c.name === SUMS) return { text: workSum((c.input ?? {}) as Record<string, unknown>), did: 'Worked it out' }
  const lot = lotOf()
  const told = await run(c.name, c.input, means, lots)
  if (engine.still(r) && lot) set((s) => ({ turn: s.turn && { ...s.turn, steps: lot.done.length, made: lot.done.length > 0 } }))
  return told
}

const desk: Desk<object> = {
  side: 'certiphase',
  store: useTeamAi,
  hold: holding,
  keys: { last: 'cp-ai-chat', now: 'cp-ai-now', pick: 'cp-ai-pick', done: 'cp-ai-done', lock: 'certiphase-ai' },
  look: lookForTeamAi,
  says() {
    const gone = took
    took = undefined
    return gone ? `${says()}\nSince your last answer they have pressed Undo it all. Taken back: ${gone}.` : says()
  },
  turn() {
    const lot: Lot = { done: [] }
    lots.push(lot)
    lots.splice(0, lots.length - KEEPS)
    return { steps: 0, before: lot }
  },
  fresh: () => ({}),
  doing: (c) => (c.name === SUMS ? 'Working it out' : doing(c.name, c.input)),
  unsure: 'The app was closed while this was being done. It may have been done, or only in part, or not at all. Read it again (cp_read) to see before you do anything else about it, and do nothing twice.',
  run: doIt,
  tell: (words) =>
    tell(words, {
      name: 'Read it',
      act() {
        if (!isHere()) toCertiphase()
        openTeamAi()
      },
    }),
}
export const engine = engineOf(desk)
