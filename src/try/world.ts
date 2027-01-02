// The made-up world that the app is tried out in: being one of the people in it, and then another, with all that they did to one
// another still there. Nothing of the person's own is touched, and nothing goes to the account or to anybody.
//
// There is one lot of lists for the whole of the visit (made.ts). To be somebody is to open them as that person (tour/server.ts) and
// lay what is theirs on a clean table. What they do is put in the lists as an account would have it, and so it is there for the next.

import { check, sorry } from '../account/api'
import { lookForBoards } from '../account/boardPhoto'
import { lookForLessons } from '../account/lessons'
import { doneAsking, doneSaying, onlyLooks, useAccount } from '../account/state'
import { blobOf, startWith } from '../account/sync'
import { putAway } from '../ai/state'
import { pictureIds } from '../model/photos'
import { addQuietly, type Aside, defaultSettings, isAside, metaOf, stepAside, useStore } from '../model/store'
import type { ID, Project, Settings } from '../model/types'
import { type KV, storage } from '../platform/storage'
import type { Row, Tables, Ways } from '../tour/server'
import { makeStand, nothingOver, type Stand } from '../tour/world'
import type { Made } from './made'
import { somebody, WHO } from './people'
import { type PersonId, useTry } from './state'
import { type Task, TASKS } from './tasks'
import { asItIs, forget, putBy, since, team } from './team/now'

interface Visit extends Made {
  stand: Stand
  table: Aside
  /** The lists as they were at first: what has gone through is told by what is different now. */
  was: Tables
  /** What has been done by itself, so that something else could be tried, with everything as it was after it. Nobody has tried it, so it is not ticked for that, but for what is done from then on. With nothing here it is never ticked by itself. */
  alone: Map<string, { tables: Tables; team: ReturnType<typeof asItIs> } | undefined>
  /** Whoever is there is only being got ready, or is on the way out: what is on the device is not theirs, or not all of it. */
  moving: boolean
  /** The settings as they were last put in the lists. */
  settings?: Settings
  /** What is being put in the lists. */
  going: Promise<void>
}
let visit: Visit | undefined

const S = () => useStore.getState()
const on = () => useTry.getState().on
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
/** These two are seen in the Certiphase part, which has a made-up company of its own. */
const inTeam = (who: PersonId | undefined): who is 'employee' | 'certiphase' => who === 'employee' || who === 'certiphase'
const theTeam = () => import('./team/visit')

// ───────────────────────── what they do goes in the lists ─────────────────────────

/** What whoever is there has done on the device goes in the lists, as it goes in an account when the two are made the same. */
function up(v: Visit): Promise<void> {
  // one after another: the second finds nothing to do, unless something was done meanwhile
  return (v.going = v.going.catch(() => {}).then(() => putUp(v)))
}
async function putUp(v: Visit): Promise<void> {
  const { me } = useAccount.getState()
  // a customer has nothing of their own on the device, and whoever has not paid cannot have changed anything
  if (visit !== v || v.moving || inTeam(on()) || !me?.firm || me.role === 'customer' || !me.may) return
  await S().save()
  const { tables: t, files } = v
  const now = new Date().toISOString()
  const firm = t.firms.find((f) => f.id === me.firm!.id)!
  const { settings, index } = S()
  if (settings !== v.settings) {
    v.settings = settings
    const row = t.settings.find((r) => r.user_id === me.id)
    if (row) Object.assign(row, { data: settings, updated_at: now })
    else t.settings.push({ user_id: me.id, data: settings, updated_at: now })
    // the company goes by what its owner has put down for it
    if (me.firm.owner) Object.assign(firm, { company: settings.company, name: settings.company.name.trim() || firm.name })
  }
  const kv = await storage()
  const here = index.filter((x) => !x.sharedBy)
  // from the bottom of the list, so that the one worked on last is at the top of the company's as well
  for (const x of [...here].reverse()) {
    // another company's job that the creator has opened goes back to that company, by what it is known as there
    const at = x.from ? { firm: x.from.firm, id: x.from.id } : { firm: firm.id as ID, id: x.id }
    const row = t.jobs.find((j) => j.firm_id === at.firm && j.id === at.id)
    if (row && !row.deleted_at && row.updated === x.updated) continue
    const kept = await kv.get<Project>(`project:${x.id}`)
    if (!kept) continue
    const { from: _from, ...rest } = kept
    const p: Project = { ...rest, id: at.id }
    const line = { meta: metaOf(p), data: p, updated: p.updated, rev: (row?.rev ?? 0) + 1, saved_by: me.id, saved_at: now, deleted_at: null }
    if (row) t.jobs.splice(t.jobs.indexOf(row), 1)
    t.jobs.unshift(Object.assign(row ?? { firm_id: at.firm, id: at.id }, line))
    for (const id of pictureIds(p)) {
      const path = `jobs/${at.firm}/${id}`
      // asked of the device and nowhere else: one that is not on it came from the lists
      const data = files.has(path) ? undefined : await kv.get<string>(`photo:${id}`)
      if (data) files.set(path, await blobOf(data))
    }
  }
  for (const j of t.jobs) if (j.firm_id === firm.id && !j.deleted_at && !here.some((x) => !x.from && x.id === j.id)) Object.assign(j, { deleted_at: now, rev: j.rev + 1 })
}

// ───────────────────────── being somebody ─────────────────────────

const ways: Ways = {
  up: () => (visit ? up(visit) : Promise.resolve()),
  // the page draws whichever of these is there, and says what was pressed on it
  pay: (x) => new Promise((done) => useTry.setState({ pay: { ...x, done } })),
  card: (x) => new Promise((done) => useTry.setState({ card: { ...x, done } })),
  give: (x) => new Promise((done) => useTry.setState({ give: { ...x, done } })),
  back: () => void check(),
  ai: {
    ask: async (body) => (await theAi()).ask(body),
    live: async (...a) => (await theAi()).live(...a),
  },
  leave: () => import('./ways').then((w) => w.stop()),
}
/** Asked for each time: what it is in the middle of saying is kept in there, and whoever is there now is the one it is said to. */
const theAi = async (): Promise<Ways['ai']> => (await import('../ai/pretend')).openAi((inTeam(on()) && team.ai) || visit!.tables, useAccount.getState().me!)

// a customer who has just paid can see what is in their account, and what is shared with them is fetched
useAccount.subscribe(({ me }, was) => {
  if (visit && !visit.moving && me?.may && was.me?.id === me.id && !was.me.may) void visit.stand.look()
})

/** Whoever is there puts down what they are doing, and is gone. */
async function off(v: Visit): Promise<void> {
  const { pay, card, give } = useTry.getState()
  useTry.setState({ pay: undefined, card: undefined, give: undefined, list: false })
  pay?.done(false)
  card?.done()
  give?.done()
  try {
    if (inTeam(on())) await (await theTeam()).leaveTeam()
    else if (on()) await up(v)
    if (on()) tick(v)
  } finally {
    v.moving = true
    // for as long as it takes whatever was still going on to find that there is nobody there, and end
    v.stand.shut()
    await wait(50)
  }
}
/** Nobody is there. Now this one is. */
async function lay(v: Visit, who: PersonId): Promise<void> {
  v.moving = true
  v.table.clear()
  nothingOver()
  if (inTeam(who)) {
    // they are in a company of their own, which answers for what is on this side. The account is only asked for the AI
    const { accountThere, IDS, enterTeam } = await theTeam()
    await v.stand.signIn(accountThere(v.tables), v.files, IDS[who], ways)
    useTry.setState({ on: who })
    team.account = v.tables
    await enterTeam(who)
    v.moving = false
    return
  }
  const me = await v.stand.signIn(v.tables, v.files, WHO[who], ways)
  if (me.role !== 'customer' && me.firm) {
    const its = <T extends { firm_id?: ID }>(r: T) => r.firm_id === me.firm!.id
    const data = v.tables.settings.find((r) => r.user_id === me.id)?.data as Settings | undefined
    const { company } = v.tables.firms.find((f) => f.id === me.firm!.id)!
    // everybody in a company has it as its owner put it down, and each has a way of their own with the rest
    useStore.setState((s) => {
      const theirs = data ? structuredClone(data) : startWith(defaultSettings(), me)
      return { settings: { ...theirs, company: { ...theirs.company, ...company }, theme: s.settings.theme, welcomed: true } }
    })
    // the one worked on last is at the top
    if (me.status !== 'removed') for (const j of v.tables.jobs.filter((j) => its(j) && !j.deleted_at).reverse()) await addQuietly(structuredClone(j.data) as Project)
  }
  // last: nothing can be put on the device of somebody who can only look
  useStore.setState({ locked: onlyLooks(me) })
  v.settings = S().settings
  useTry.setState({ on: who })
  v.moving = false
  await v.stand.look()
  // one that was still being read when they were last here is waited for again
  if (me.role !== 'customer' && me.may) await lookForBoards()
  await lookForLessons()
}

/** Everything as it is before anybody has done anything. */
async function fresh(): Promise<Made & Pick<Visit, 'was' | 'alone'>> {
  const { madeWorld } = await import('./made')
  const made = await madeWorld()
  return { ...made, was: structuredClone(made.tables), alone: new Map() }
}
/** In from the creator's own page, with everything of theirs put by. If it cannot be, nothing has been moved. */
async function goIn(): Promise<Visit> {
  if (visit) return visit
  if (isAside()) throw new Error('Leave the demo first.')
  ticks ??= await storage()
  const stand = await makeStand()
  if (!stand) throw new Error('There are no accounts in this copy of the app, so there is nobody else to be.')
  const made = await fresh()
  try {
    const table = await stepAside(stand.settled)
    visit = { ...made, stand, table, moving: true, going: Promise.resolve() }
  } catch (e) {
    stand.gone()
    throw e
  }
  return visit
}
/** Out again, whatever state it is in, and everything of the creator's own is back as it was. */
async function goOut(v: Visit): Promise<void> {
  await off(v).catch(console.error)
  visit = undefined
  // off the screen first, then who they are, and only then what is theirs
  v.table.clear()
  v.stand.gone()
  await v.table.back()
  forget()
  useTry.setState({ on: undefined })
}
/** Something went wrong on the way: nobody is left half one person and half another. */
async function orOut<T>(v: Visit, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    await goOut(v)
    throw e
  }
}

let last: Promise<unknown> = Promise.resolve()
/** One thing at a time, with the page put away before anything is changed: what keeps its words as it closes has a moment to do it in. */
function inTurn(words: string, fn: () => Promise<void>): Promise<void> {
  const next = last.then(async () => {
    const mine = !useTry.getState().busy
    if (mine) useTry.setState({ busy: words })
    try {
      await wait(50)
      await fn()
    } finally {
      if (mine) useTry.setState({ busy: undefined })
    }
  })
  last = next.catch(() => {})
  return next
}
const READY = 'Getting it ready…'

/** Be one of them: from the creator's own page, or from being somebody else. */
export const beSomebody = (who: PersonId): Promise<void> =>
  inTurn(READY, async () => {
    const v = await goIn()
    await orOut(v, async () => {
      await off(v)
      await lay(v, who)
    })
  })

/** Everything there as it was at first. They stay whoever they are. */
export const startAgain = (): Promise<void> =>
  inTurn(READY, async () => {
    const v = visit
    const who = on()
    if (!v || !who) return
    await orOut(v, async () => {
      await off(v)
      Object.assign(v, await fresh())
      forget()
      await lay(v, who)
    })
  })

/** Back to themselves, with everything of their own exactly as it was. */
export const stopTrying = (): Promise<void> =>
  inTurn('Back to your own account…', async () => {
    if (visit) await goOut(visit)
  })

// ───────────────────────── what has been tried ─────────────────────────

/** What has been ticked, and what they wrote, is kept with the creator's own things and not with those of whoever they are being. */
const KEEP = 'tried'
let ticks: KV | undefined
useTry.subscribe(({ done }, was) => {
  if (done !== was.done && ticks) void ticks.set(KEEP, done).catch(() => {})
})
/** What was tried on another day, out of what is kept with the creator's own things. For the page, before anybody has gone in. */
export async function triedBefore(): Promise<void> {
  if (isAside()) return
  ticks = await storage()
  const had = await ticks.get<Record<string, true | string>>(KEEP)
  if (had) useTry.setState((s) => ({ done: { ...had, ...s.done } }))
}

let checking = false
/** The lists as they are now. What is on a line is only ever put in place of what was there, so the lines are enough. */
const asTheyAre = (t: Tables): Tables => Object.fromEntries(Object.entries(t).map(([list, rows]) => [list, (rows as Row[] | undefined)?.map((r) => ({ ...r }))])) as unknown as Tables
/** Whether one of them has gone through. Nothing, if it has. */
function missing(t: Task, v: Pick<Visit, 'tables' | 'was'>): string | undefined {
  try {
    return t.worked!(v.tables, v.was)
  } catch {
    // something that it goes by is not there
    return 'It cannot be found.'
  }
}
/** Whether it has gone through for somebody who tried it. */
function tried(t: Task, v: Visit): boolean {
  if (!v.alone.has(t.id)) return !missing(t, v)
  const then = v.alone.get(t.id)
  return !!then && !since(then.team, () => missing(t, { tables: { ...v.tables, did: v.tables.did?.slice(then.tables.did?.length) }, was: then.tables }))
}
/** Something else needed it, so it has been done by itself, and they have not tried it since. */
const doneForThem = (t: Task, v: Visit): boolean => !!t.worked && v.alone.has(t.id) && !tried(t, v)
function tick(v: Visit): void {
  if (checking) return
  const { done } = useTry.getState()
  // what they have written about one stays, until they take it off themselves
  const got = TASKS.filter((t) => t.worked && done[t.id] === undefined && tried(t, v))
  if (got.length) useTry.setState((s) => ({ done: { ...s.done, ...Object.fromEntries(got.map((t) => [t.id, true as const])) } }))
}
/** Tick what has gone through since it was last looked at. */
export const lookAtTasks = (): void => {
  const v = visit
  if (!v || v.moving || checking) return
  void up(v)
    .then(() => visit === v && tick(v))
    .catch(() => {})
}

const called = (id?: string): Task | undefined => TASKS.find((t) => t.id === id)
/**
 * What comes before this one is done by itself, where nobody has done it since they went in. It may be ticked, from another day or from
 * before they started again: but everything is then as it was at first, and there would be nothing to do where they are taken. Gives
 * back what has been done.
 */
async function first(t: Task): Promise<Task[]> {
  // the one that is furthest back first
  const before: Task[] = []
  for (let x = called(t.after); x; x = called(x.after)) before.unshift(x)
  if (before.length && visit) await up(visit).catch(() => {})
  // where it has been done for them already, what somebody else asked for has had its answer: so it is asked for once more
  const last = before.at(-1)
  const used = visit && last?.who !== t.who && doneForThem(t, visit) ? last : undefined
  const left = () => before.filter((x) => x.run && x.worked && (!visit || x === used || missing(x, visit)))
  const done: Task[] = []
  if (left().length)
    await inTurn(READY, async () => {
      const v = await goIn()
      await orOut(v, async () => {
        // what they have done themselves counts, up to here
        tick(v)
        checking = true
        for (const x of left()) {
          const not = TASKS.filter((t) => t.worked && !tried(t, v))
          if (on() !== x.who) {
            await off(v)
            await lay(v, x.who)
          }
          try {
            await x.run!()
            await up(v)
            done.push(x)
          } catch (e) {
            // they may have been half way through it themselves. They are taken there all the same
            console.warn(`“${x.name}” could not be done by itself:`, e)
            return
          } finally {
            // to say yes to a quote is to have opened it as well: nobody has tried that either
            const then = { tables: asTheyAre(v.tables), team: asItIs() }
            // some go by how things are, whoever had them so: only the person can say that they have tried one of those
            for (const t of not) if (tried(t, v)) v.alone.set(t.id, since(then.team, () => missing(t, { tables: { ...v.tables, did: [] }, was: then.tables })) ? then : undefined)
          }
        }
      }).finally(() => (checking = false))
    })
  return done
}

/** Be whoever it is for, and go to where it is done, with whatever comes before it done. */
export async function takeMeTo(task: string): Promise<void> {
  const t = called(task)
  if (!t) return
  const done = await first(t)
  if (on() !== t.who) await beSomebody(t.who)
  const { screen } = S().ui
  nothingOver()
  doneAsking()
  doneSaying()
  // on a phone it is over the whole of the page
  putAway()
  // what a page is to have open it is told as it comes up, and what it has open is its own. So the one that is there is left first, and so is a job
  if (!inTeam(t.who)) {
    await S().closeProject()
    if (screen === 'home') S().setUi({ screen: 'tools' })
  }
  await wait(50)
  await t.go?.()
  // it is the list that brought them here and that they go back to, not whatever page was there for that moment
  if (!inTeam(t.who)) S().setUi({ from: undefined })
  if (!done.length) {
    if (visit && doneForThem(t, visit)) S().toast('This was done for you before. If there is nothing left to press here, Start again puts everything back.', 7000)
    return
  }
  const [a] = done
  S().toast(done.length > 1 ? `“${a.name}” and ${done.length - 1} more come first, so they have been done for you.` : `“${a.name}” comes first, so it has been done for you${a.who === t.who ? '' : `, as ${somebody(a.who).name}`}.`, 8000)
}

/** All of them in an order that they can be done in: each person's own as they are listed, and what waits for somebody else once that has been done. */
export function inOrder(tasks: readonly Task[]): Task[] {
  const left = [...tasks]
  const out: Task[] = []
  const can = (t: Task) => !left.some((x) => x.id === t.after || x.who === t.ends)
  while (left.length) {
    // whoever it is goes on for as long as there is anything for them to do
    const next = left.find((t) => t.who === out.at(-1)?.who && can(t)) ?? left.find(can) ?? left[0]
    left.splice(left.indexOf(next), 1)
    out.push(next)
  }
  return out
}

/** Go through everything that can be done without the page. `told`: each as it is done, with what went wrong, if anything did. If that throws, it is enough: no more of them are done, and everything is put back as it is at the end. */
export const checkAll = (told: (t: Task, how?: string) => void): Promise<void> =>
  inTurn('Checking them all…', async () => {
    const who = on()
    const had = visit && { tables: visit.tables, files: visit.files, was: visit.was, alone: visit.alone }
    let enough: { e: unknown } | undefined
    const v = await goIn()
    await orOut(v, async () => {
      let theirs: (() => void) | undefined
      if (had) {
        await off(v)
        theirs = putBy()
        Object.assign(v, await fresh())
      }
      // from here until everything is put back: what goes through by itself has not been tried by anybody, and is not ticked
      checking = true
      const wrong = new Set<string>()
      for (const t of inOrder(TASKS.filter((t) => t.run))) {
        let how: string | undefined
        if (on() !== t.who) {
          await off(v)
          await lay(v, t.who)
        }
        if (t.after && wrong.has(t.after)) how = `“${called(t.after)!.name}” comes first, and did not go through.`
        else
          try {
            await t.run!()
            await up(v)
            how = t.worked && missing(t, v)
          } catch (e) {
            how = sorry(e)
          }
        if (how) wrong.add(t.id)
        try {
          told(t, how)
        } catch (e) {
          enough = { e }
          break
        }
      }
      if (!had || !who) return
      // they were somebody already, and are again, with things as they had left them
      await off(v)
      theirs?.()
      Object.assign(v, had)
      await lay(v, who)
    })
    if (!had || !who) await goOut(v)
    if (enough) throw enough.e
  }).finally(() => (checking = false))
