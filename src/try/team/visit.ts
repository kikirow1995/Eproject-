// Going into the made-up company as one of the two people that there are to be in it, and coming out of it again.
//
// The section has one company at a time for the whole of the page: what is on the screen, what is still to be sent, and where to. So
// the real one is let go of before this one is taken in, and nothing of the one is ever in the hands of the other. Once this one has
// been there, the real one only comes back in a page that has been loaded afresh: a photo that was still being made smaller as somebody
// stopped would otherwise be put away with the creator's own.

import type { Host } from '../../certiphase/host'
import { sendWaiting } from '../../certiphase/data/feedback'
import { start, theHost, useCp } from '../../certiphase/data/store'
import { nothing, type ID } from '../../certiphase/model/types'
import { arriveAt, go, leaveFor, type Place } from '../../certiphase/ui/nav'
import { isAside, useStore } from '../../model/store'
import { sendFile } from '../../platform/send'
import { MADE_UP } from '../../account/state'
import type { Tables } from '../../tour/server'
import { teamAi } from '../../ai/team/way'
import { accountOf } from './account'
import { backendFor, type World } from './backend'
import { company } from './company'
import { ALEX, asItIs, no, SAM, team } from './now'
import { trainingIn } from './training'

export { forget } from './now'

export type Who = 'employee' | 'certiphase'
/** Who each of them is there. */
export const IDS: Record<Who, ID> = { employee: SAM, certiphase: ALEX }

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** Whether everything that was done has gone, and what came of it is back. */
const quiet = (): boolean => !useCp.getState().busy && !useCp.getState().queue.length
/** Until it is, but never for longer than `most`. */
async function hush(most: number): Promise<boolean> {
  for (const end = Date.now() + most; !quiet(); await wait(15)) if (Date.now() > end) return false
  return true
}

/** The creator has only just added a photo in the real company. They are made smaller and put on its list one after another, so there may be more to come. */
function adding(): boolean {
  const { me, all } = useCp.getState()
  const ago = (at: string) => Date.now() - Date.parse(at)
  return Object.values(all.files).some((f) => f.by_id === me.id && ago(f.created_at) >= 0 && ago(f.created_at) < 3000)
}
/**
 * What the creator has just done in the real company goes first, for a little while. The rest of it is on the device, and goes when that is
 * next opened: with no signal there is nothing to wait for. Nobody goes in while photos are still being added, as those would be lost in the made-up company.
 */
async function letGo(): Promise<void> {
  const from = Date.now()
  const past = (ms: number) => Date.now() - from > ms
  const sent = () => quiet() || (!useCp.getState().busy && !useCp.getState().online)
  for (; !past(1200) || adding() || !(sent() || past(5000)); await wait(50))
    if (past(60000)) throw new Error('Your own photos are still being added. Try again in a moment.')
}

/** Whoever is in the section after somebody has left it: nobody, of no company. Nothing can be asked for or sent as them. */
const nobody: Host = {
  me: { id: no(0), name: '', email: '', boss: false },
  backend: backendFor({ all: nothing(), there: new Map(), waiting: new Set(), files: new Map(), feedback: [] }, { id: '', boss: false }, () => true),
  signOut: () => {},
}

let watching = false
/** Should the real company ever be opened in the same page after this one, it gets no further than being asked for: the page is loaded again, and it is there. */
export function watch(): void {
  if (watching) return
  watching = true
  useCp.subscribe(({ me }) => {
    if (!me.id || me.id.startsWith(MADE_UP)) return
    void start(nobody)
    void useStore
      .getState()
      .save()
      .catch(() => {})
      .finally(() => globalThis.location?.reload())
  })
}

let on: { who: Who; host: Host; world: World; left: boolean } | undefined

function theWorld(): World {
  if (team.world) return team.world
  const world = company()
  team.world = world
  team.was = asItIs()
  return world
}
/** The made-up account as they have it: what is asked of it from in there is the AI. The same one for as long as the company is. */
export const accountThere = (t: Tables): Tables => (team.ai ??= accountOf(t, theWorld()))

/** One of the two, as the section wants whoever it is opened for. The same one for as long as they are in it. */
export function hostOf(who: Who): Host {
  if (on?.who === who && on.world === team.world) return on.host
  if (on) on.left = true
  const world = theWorld()
  const { name, boss } = world.all.staff[IDS[who]]
  const me = { id: IDS[who], name, email: world.all.people[IDS[who]].email, boss }
  const now: NonNullable<typeof on> = { who, host: nobody, world, left: false }
  const backend = backendFor(world, me, () => now.left)
  now.host = {
    me,
    backend: {
      ...backend,
      // who has the AI is known to the made-up account, and the rest of it to the company
      accounts: async () => {
        const [all, { aiKnown }] = await Promise.all([backend.accounts(), import('../../tour/server')])
        return all.map((a) => ({ ...a, ...aiKnown(a.id) }))
      },
      send: (op) =>
        backend.send(op).catch((e: Error) => {
          team.no = e.message
          throw e
        }),
    },
    // read and shown on the device itself, as the real one does it
    readCertificate: async (pdf) => (await import('../../account/certiphaseCerts')).readCertificate(pdf),
    openPdf: async (pdf) => (await import('../../platform/pdf')).openPdf(pdf),
    marked: async (picture, on) => (await import('../../features/Marks')).withMarks(picture, on),
    // on the device it is among the creator's own, by the name that the real one of the same day has: a payroll, or a calendar to be put on a phone
    save: async (blob, name) => void (await sendFile(blob, `Made up - ${name}`, name)),
    signOut: () => void import('../ways').then((w) => w.stop()),
    ai: teamAi(boss),
    training: trainingIn(world, me),
    theme: {
      // the strip along the top goes by the app's own, and so does this: they are never different. The creator's is put by for as long as somebody else is there
      now: () => useStore.getState().settings.theme,
      set(to) {
        if (isAside()) useStore.getState().setSettings((s) => void (s.theme = to))
      },
    },
  }
  on = now
  return now.host
}

/** Whatever the section remembers in the browser, such as whether its jobs are shown as a list: put back afterwards as the creator had it. */
let kept: Map<string, string> | undefined
const small = (): string[] => {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith('cp-'))
  } catch {
    return []
  }
}
const remember = () => (kept ??= new Map(small().map((k) => [k, localStorage.getItem(k) ?? ''])))
function putBack(): void {
  if (!kept) return
  for (const k of small()) if (!kept.has(k)) localStorage.removeItem(k)
  for (const [k, v] of kept) localStorage.setItem(k, v)
  kept = undefined
}

/** Be one of them. */
export async function enterTeam(who: Who): Promise<void> {
  await leaveTeam()
  const real = theHost()
  if (real && !real.backend.demo) await letGo()
  remember()
  arriveAt({ page: 'home' })
  await start(hostOf(who))
  watch()
}

/** Out of it again, for somebody else or for good. What they had only just pressed is there for the next of them. */
export async function leaveTeam(): Promise<void> {
  if (!on) return
  await hush(2000)
  await sendWaiting().catch(() => {})
  // the browser's Back goes by where the section was come into
  await leaveFor(() => {})
  on.left = true
  on = undefined
  await start(nobody)
  putBack()
}

/** To the page where something is done. If the section has not been opened yet, that is the page it opens on. */
export async function goTo({ page, ...more }: Place): Promise<void> {
  // it marks its first page a moment after it has opened, and one gone to before that would be marked twice over
  while (team.shown !== undefined && Date.now() - team.shown < 200) await wait(40)
  if (team.shown === undefined) arriveAt({ page, ...more })
  else go(page, more)
}

/** Whether it is them who is there, and not the creator with the real company, which is kept in the same place. */
export const isThere = (who: string): boolean => !!on && on.who === who && theHost() === on.host

/** Until everything that has been done has gone to the made-up account and what came of it is back. Fails in the account's own words, if there was something that it would not have. */
export async function settled(): Promise<void> {
  if (!(await hush(8000)) || useCp.getState().phase !== 'ready') throw new Error('The made-up account has not answered.')
  const words = team.no
  team.no = undefined
  if (words) throw new Error(words)
}
