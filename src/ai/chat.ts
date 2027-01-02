// The chat with EProject's AI: what the engine (engine.ts) does not know of itself. What goes with what somebody says is what is on their
// screen here (say.ts), what Claude wants done is done to the build that is open (tools.ts), in front of whoever is looking, and they
// are put back where they were once it is over.

import { leave } from '../account/Sides'
import { lookingFrom } from '../features/camera'
import { closeJob, goThrough, lookFrom, setAside } from '../features/explaining'
import { type Layers, type UI, useStore } from '../model/store'
import type { Looked, Project } from '../model/types'
import { goToPlace, placeOf, type Place } from '../platform/back'
import { idleFor } from '../platform/beside'
import { groundLevel } from '../three/walk'
import { dialogOpen, oneDialog } from '../ui/kit'
import { lookForAi } from './ask'
import { holding } from './attach'
import { doingOf, makesScenes } from './doing'
import { type Call, type Desk, engineOf, inSight, type Run as Any } from './engine'
import { appSays } from './say'
import { besidePage, openAi, stripAi, useAi } from './state'
import { DOING, notHere, runTool, type Told, WAS } from './tools'

const ai = () => useAi.getState()
const set = useAi.setState
const app = () => useStore.getState()
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))

/** What is kept about what is being done, from one thing to the next. */
interface Own {
  /** Where they were before anything was looked at, to be put back there. */
  was?: { place: Place; from?: Looked; back?: unknown; layers: Pick<Layers, 'allLevels' | 'roof'>; job: Pick<UI, 'through' | 'explainId' | 'explainAt'> }
  /** The last thing done took them somewhere on purpose, and that is where they stay. */
  took?: boolean
  /** A building was put up, so it is that which they want to see. */
  built?: boolean
  /** The floor that it was put on, where all of it is on the one. */
  floor?: string
}
type Run = Any<Own>

const desk: Desk<Own> = {
  side: 'eproject',
  store: useAi,
  hold: holding,
  keys: { last: 'ai-chat', now: 'ai-now', pick: 'ai-pick', done: 'ai-done', lock: 'eproject-ai' },
  look: lookForAi,
  says: () => appSays(),
  about: () => {
    const p = app().project
    return p ? { id: p.id, name: p.name } : undefined
  },
  turn: () => ({ job: app().project?.id, steps: 0 }),
  fresh: () => ({}),
  doing: (c) => DOING[WAS[c.name] ?? c.name] ?? 'Working on it',
  unsure: 'The app was closed while this was being done. It may have been done, or only in part, or not at all. Read the build again to see before you do anything else to it.',
  run: (r, c) => doIt(r, c),
  back: (r, made) => putBack(r, made),
  tell: (words) =>
    app().toastWith(words, {
      label: 'Read it',
      run() {
        // they have gone over to the other app meanwhile, which has a chat of its own
        if (away()) leave()
        openAi()
      },
    }),
}
export const engine = engineOf(desk)
export const { atWork, pick, begin, pickUp, lookForChats, openChat, newChat, renameChat, deleteChat, send, goOn, takeOver, lookAgain, stop } = engine

/** Where they were, or where there is something to see. */
async function putBack(r: Run, made: boolean): Promise<void> {
  const p = app().project
  if (!r.own.was) return
  const { place, from, back, layers, job } = r.own.was
  // a look from above has the roof on or off and one floor or all of them, which is for them to choose. A scene that is up has its own floors
  app().setLayers(app().ui.through ? { roof: layers.roof } : layers)
  // whoever has opened another job since is where they want to be on it, and so is whoever has gone over to Certiphase
  if (r.own.took || away() || place.project !== p?.id) return
  // something was put up on the job they have open: that is what they want to see next
  if (made && p && (r.own.built || place.ui.screen !== 'project' || place.ui.tab !== 'model')) {
    const { ui, setUi } = app()
    const b = p.buildings.find((x) => x.id === ui.buildingId)
    // two sockets in a bedroom are upstairs, and a house is looked at from the ground up
    const l = b?.levels.find((x) => x.id === r.own.floor) ?? (b && groundLevel(b))
    return setUi({ screen: 'project', tab: 'model', mode: '2d', face: 'plan', selection: null, ...(l ? { levelId: l.id } : {}), fitNonce: (ui.fitNonce ?? 0) + 1, from: undefined })
  }
  await goToPlace(place)
  const now = app().project
  const has = (id?: string) => !!id && !!now?.explains?.some((e) => e.id === id)
  const scene = has(job.through?.id) ? job.through : undefined
  const drawing = place.ui.screen === 'project' && place.ui.tab === 'model'
  // a job that was being gone through goes on from the same scene, and the page of one that was open is open again
  if (scene && drawing) goThrough(scene.id, scene.i, !!scene.edit)
  else if (now && drawing) lookFrom(now, from)
  app().setUi({ from: back as never, ...(scene && !drawing ? { through: scene } : {}), ...(has(job.explainId) ? { explainId: job.explainId, explainAt: job.explainAt } : {}) })
}

/** They are in Certiphase, and nothing of this side is on the screen. */
const away = () => app().ui.screen === 'certiphase'

// ───────────────────────── one thing done ─────────────────────────

/** What can be done whatever job is open, or with none. */
const ANY = new Set(['builds', 'find', 'how', 'work_out', 'make', 'lesson', 'open_page', 'feedback', 'ask_for_job'])
/** What is done on the screen, in front of whoever is looking. */
const SEEN = new Set(['look', 'show', 'build', 'open_page', 'suggest', 'ask_for_job', 'feedback'])
/** What takes somebody somewhere on purpose. */
const TAKES = new Set(['show', 'open_page', 'ask_for_job', 'feedback'])
/** A certificate or a quote that is begun comes up on the screen, and is where they are from then on. */
const begins = (c: Call): boolean => (c.name === 'certificate' || c.name === 'quote') && (c.input as { do?: unknown } | null)?.do === 'start'
/** Scenes of a job are made in front of them, each where it is looked at from, and they are left at the first of them to go through it. */
const films = (c: Call): boolean => c.name === 'jobs' && makesScenes(c.input)
const goes = (c: Call): boolean => c.name === 'jobs' && doingOf(c.input) === 'go'

async function doIt(r: Run, call: Call): Promise<Told> {
  const c = { ...call, name: WAS[call.name] ?? call.name }
  const turn = ai().turn
  let up: UI['through']
  const elsewhere = () => !ANY.has(c.name) && !!turn && turn.job !== app().project?.id
  if (elsewhere()) return notHere(turn?.job)
  if (SEEN.has(c.name) || begins(c) || films(c) || goes(c)) {
    await inSight()
    const stays = begins(c) || films(c)
    /** They are taken from whatever they have on the screen, for as long as it takes. */
    const looks = c.name === 'look' || c.name === 'build' || stays
    const page = { explainId: app().ui.explainId, explainAt: app().ui.explainAt }
    if ((looks || away()) && !(await quiet(r)))
      return {
        wrong: true,
        text:
          c.name === 'look'
            ? 'They are in the middle of something else on the screen, so nothing could be looked at. Go by the words (read_build) instead.'
            : 'NOT done: they are in the middle of something else on the screen. Tell them what you have ready, and to say "carry on" when they are.',
      }
    if (elsewhere()) return notHere(turn?.job)
    if (looks) {
      const s = app()
      // wherever they were taken to on purpose, as to a certificate that was begun, is where they are from then on
      if (!stays && (!r.own.was || r.own.took)) {
        r.own.was = { place: placeOf(s), from: s.ui.screen === 'project' && s.ui.tab === 'model' ? lookingFrom() : undefined, back: s.ui.from, layers: r.own.was?.layers ?? { allLevels: s.ui.layers.allLevels, roof: s.ui.layers.roof }, job: { through: s.ui.through, ...page } }
        r.own.built = false
      }
      // a scene that is up is put down before anything else is looked at: that would be taken for where it is looked at from
      up = films(c) ? s.ui.through : undefined
      if (c.name === 'build') closeJob()
      else if (!begins(c)) setAside()
      // and one is not made with the roof as it was left by a look round
      if (films(c) && r.own.was) s.setLayers(r.own.was.layers)
    }
    // there is not the room for both of them, and what is about to be done is to be seen
    if (c.name !== 'look' && !besidePage()) stripAi()
  }
  // it was waited for, and it may be somebody else who is there by now, or another job that is open
  if (!engine.still(r)) return { wrong: true, text: 'NOT done: whoever asked for it has gone.' }
  if (elsewhere()) return notHere(turn?.job)
  const { project: before, past: had } = app()
  const told = await runTool(c.name, c.input)
  if (TAKES.has(c.name) || goes(c) || ((begins(c) || films(c)) && told.changed)) r.own.took = !told.wrong || r.own.took
  if (c.name === 'build' && told.changed) {
    r.own.built = true
    r.own.floor = oneFloor(before, app().project)
  }
  if (c.name === 'look' || c.name === 'build') {
    r.own.took = false
    // somebody who was on another page is back on it at once: it was only looked at
    if (r.own.was && !r.own.built && (r.own.was.place.ui.screen !== 'project' || r.own.was.place.ui.tab !== 'model')) {
      await putBack(r, false)
      r.own.was = undefined
    }
  }
  // nothing was made after all, and the scene that was put down for it is up again
  if (up && !told.changed && !app().ui.through && app().project?.id === before?.id) goThrough(up.id, up.i, !!up.edit)
  if (told.changed) count(before, had, c.name !== 'jobs')
  if (c.name === 'builds' && !told.wrong) {
    // what is said from here on is about the one it has opened
    const now = app().project
    if (now && now.id !== turn?.job) {
      set({ turn: { job: now.id, steps: 0 } })
      r.own.was = undefined
      engine.turnTo(r, now.id)
    }
  }
  return told
}

/** The floor that has all of what is new on it. None, where more than one of them has something. */
function oneFloor(was: Project | null, now: Project | null): string | undefined {
  if (!was || !now) return undefined
  const levels = (p: Project) => p.buildings.flatMap((b) => b.levels)
  const had = new Set<unknown>([...levels(was), ...[...was.points, ...was.boards].map((x) => x.id)])
  const on = new Set([...levels(now).filter((l) => !had.has(l)).map((l) => l.id), ...[...now.points, ...now.boards].filter((x) => !had.has(x.id)).map((x) => x.levelId)])
  return on.size === 1 ? [...on][0] : undefined
}
/** How many steps back it is to how the job was, as long as nobody else has done anything to it in between. `had`: the steps there were already. */
function count(before: Project | null, had: readonly Project[], drawn: boolean): void {
  const { turn } = ai()
  const { past } = app()
  if (!turn || !before) return
  // (the picture of a scene may have been put by since it was asked for, and that is no step: it goes from the first that is new)
  const at = past.findIndex((q) => !had.includes(q))
  // the last of it was taken back again
  if (at < 0) return set({ turn: { ...turn, steps: Math.max(0, turn.steps - 1), made: turn.steps > 1, mixed: turn.mixed || !turn.steps } })
  const first = turn.steps ? (turn.before as Project) : past[at]
  const steps = turn.steps + past.length - at
  set({ turn: { ...turn, before: first, steps, made: true, drawn: turn.drawn || drawn, mixed: turn.mixed || past.length - past.indexOf(first) !== steps } })
}
/** Whether all that was done can still be taken back in one go: nothing else has been done to the job since. */
export function canUndo(): boolean {
  const { turn } = ai()
  const { past, project } = app()
  return !!turn?.made && !turn.mixed && !!turn.steps && !atWork() && project?.id === turn.job && past.length - past.indexOf(turn.before as Project) === turn.steps
}
/** Everything it did for the last thing asked, taken back. */
export function undoAll(): void {
  if (!canUndo()) return
  const n = ai().turn!.steps
  for (let i = 0; i < n; i++) app().undo()
  set((s) => ({ turn: s.turn && { ...s.turn, steps: 0, made: false } }))
  app().toast('All that the AI did has been taken back. Redo puts it back again.', 5000)
}

/** Nothing is taken off the screen that somebody is in the middle of. False: they went on with it too long to wait for. */
async function quiet(r: Run): Promise<boolean> {
  const inHand = () => {
    // it waits for them to come back to this side
    if (away()) return true
    const el = document.activeElement as HTMLElement | null
    const typing = !!el && !el.closest('.ai') && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/checkbox|radio|range|button/.test((el as HTMLInputElement).type)))
    if (typing && idleFor() < 6000) return true
    // the page of a job can be put away for this: whatever is written on it is kept as it is written, and it is open again afterwards
    if (app().ui.explainId && oneDialog()) app().setUi({ explainId: undefined })
    return dialogOpen()
  }
  for (let i = 0; i < 90 && inHand(); i++) {
    if (r.stop) return false
    await wait(500)
  }
  return !inHand()
}
