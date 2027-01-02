// What the AI on this side can do, and how it is seen to. Claude asks for something by its name. It is done here, by the same steps as the
// pages take, on the sign-in of whoever is asking: what they are not allowed is not done at all, and it is told why. Whatever takes more
// than one change is done whole or not at all, and is only said to be done once the account has it. Everything can be taken back.
//
// The app around the section has the chat itself, which is the same for both of them, and asks for this when somebody opens it.

import { mayDo } from '../data/rights'
import { refusal, type Who } from '../data/rules'
import { useCp, watch } from '../data/store'
import type { All } from '../model/types'
import { cost, money } from './costs'
import type { Did, Doing, Lot, Means, Tool } from './doing'
import { client, job, note } from './jobs'
import { feedback, openPage } from './open'
import { quote } from './quotes'
import { find, read } from './read'
import { type Bag, bagOf, No, text } from './said'
import { kit, post, task } from './team'
import { hours, leave, visit } from './time'

export { placeIn } from './made'
export { wayTo } from './open'
export { says } from './says'
export type { Lot, Means, SentOne } from './doing'

interface Can {
  run: Tool
  /** What it is at, while it is at it. */
  doing: (x: Bag) => string
  /** Nothing is changed by it. */
  looks?: true
  /** For the creator only. */
  boss?: true
}
const by = (k: string, words: Record<string, string>, other: string) => (x: Bag) => words[text(x[k]) ?? ''] ?? other
const TOOLS: Record<string, Can> = {
  cp_read: {
    run: read, looks: true,
    doing: by('what', {
      today: 'Looking at today', jobs: 'Looking through the jobs', job: 'Reading the job', calendar: 'Looking at the calendar', hours: 'Going through the hours', clients: 'Looking through the clients', client: 'Reading about the client', certificates: 'Looking through the certificates', tasks: 'Looking at the tasks', bills: 'Looking through the invoices',
      expenses: 'Looking through the expenses', money: 'Going through the money', leave: 'Looking at the leave', notices: 'Reading the announcements', documents: 'Looking through the documents', equipment: 'Looking at the equipment', people: 'Looking at who works there',
    }, 'Looking'),
  },
  cp_find: { run: find, looks: true, doing: () => 'Looking for it' },
  cp_job: { run: job, doing: by('do', { new: 'Putting in the job', already_done: 'Putting in the job', change: 'Changing the job' }, 'Updating the job') },
  cp_quote: { run: quote, boss: true, doing: by('do', { new: 'Writing the quote', accepted: 'Making it a job', remove: 'Taking the quote out' }, 'Changing the quote') },
  cp_client: { run: client, boss: true, doing: by('do', { new: 'Adding the client' }, 'Changing the client') },
  cp_visit: { run: visit, doing: by('do', { add: 'Putting it in the calendar', remove: 'Taking it out of the calendar' }, 'Changing the calendar') },
  cp_hours: { run: hours, doing: by('do', { add: 'Putting the hours in', remove: 'Taking the hours out', start: 'Clocking in', stop: 'Clocking out', submit: 'Submitting the hours', approve: 'Approving the hours', query: 'Asking about the hours' }, 'Putting the hours right') },
  cp_note: { run: note, doing: by('do', { add: 'Writing the note', checklist: 'Adding to the checklist', tick: 'Ticking it off', untick: 'Taking the tick off', photos: 'Keeping the photos', remove: 'Taking the note out' }, 'Changing the note') },
  cp_cost: { run: cost, doing: (x) => (text(x.do) === 'add' ? by('what', { materials: 'Putting the materials in', receipt: 'Filing the receipt' }, 'Putting the expense in')(x) : by('do', { remove: 'Taking it out', approve: 'Approving it', decline: 'Declining it', paid: 'Marking it as paid' }, 'Putting it right')(x)) },
  cp_money: { run: money, boss: true, doing: by('do', { invoice: 'Writing down the invoice', payment: 'Writing down the payment', remove: 'Taking it out' }, 'Putting it right') },
  cp_task: { run: task, doing: by('do', { new: 'Putting in the task', remove: 'Taking the task out', sign_off: 'Signing it off', return: 'Sending it back', end: 'Ending the task', done: 'Answering the task', not_done: 'Answering the task' }, 'Changing the task') },
  cp_post: { run: post, boss: true, doing: by('do', { new: 'Posting the announcement', remove: 'Taking it down' }, 'Changing the announcement') },
  cp_leave: { run: leave, doing: by('do', { approve: 'Approving the leave', decline: 'Declining the leave', cancel: 'Cancelling the leave', ask: 'Asking for the leave' }, 'Putting the leave in') },
  cp_kit: { run: kit, doing: by('do', { fault: 'Writing down the fault', repaired: 'Marking it as repaired', new: 'Adding it' }, 'Changing it') },
  cp_open: { run: openPage, looks: true, doing: () => 'Opening the page' },
  cp_feedback: { run: feedback, looks: true, doing: () => 'Writing it down' },
}
const UNDO = 'cp_undo'
/** What there is for the creator, and for somebody who works for them. */
export const toolsFor = (boss: boolean): string[] => [...Object.keys(TOOLS).filter((k) => boss || !TOOLS[k].boss), UNDO]
/** What it is at, in a few words. */
export const doing = (name: string, input: unknown): string => (name === UNDO ? 'Taking it back' : (TOOLS[name]?.doing(bagOf(input)) ?? 'Working'))

export interface Told {
  text: string
  did?: string
  made?: string
  pics?: { data: string }[]
  wrong?: boolean
  /** Why some of what was to be taken back could not be, in words for them. */
  not?: string[]
}
const wrong = (text_: string): Told => ({ text: text_, wrong: true })

/** Why something cannot be done by whoever is asking, in words for them. What the account would refuse is not begun. */
const may = (all: All, o: Parameters<typeof refusal>[1], me: Who): string | undefined => refusal(all, o, me) ?? (me.boss || mayDo(all, o, me.id) ? undefined : 'Only their manager can do that.')
/** How long the account is waited for. It mostly takes a moment: this is for a big photo, or a poor signal. */
const WAIT = 12_000
const onItsWay = (): string =>
  useCp.getState().online ? '\nIt is still on its way to the account: say that it may take a moment to show for anybody else.' : '\nThere is no signal. It is kept on this device and goes to the account by itself once there is one. Until then nobody else can see it, so tell them that.'
const why = (e: unknown): string => (e instanceof Error && e.message ? e.message : 'something went wrong in the app')
/** Each of the ways back, the last of what was done first. What one of them cannot do does not stop the rest. */
function goBack(ways: readonly (() => void)[]): string[] {
  const failed: string[] = []
  for (const way of [...ways].reverse())
    try {
      way()
    } catch (e) {
      failed.push(why(e))
    }
  return [...new Set(failed)]
}

/** Take back all that was done for the last thing that was asked for. Again, and it is the one before that. */
export async function takeBack(lots: readonly Lot[]): Promise<Told> {
  const lot = lots.reduce<Lot | undefined>((last, l) => (l.done.length ? l : last), undefined)
  if (!lot) return wrong('There is nothing here to take back. What was done before the app was last opened is changed by hand, or with the tool that it was done with.')
  const { done } = lot
  lot.done = []
  const w = watch(may)
  const failed = goBack(done.flatMap((x) => x.ways))
  const is = await w.came(WAIT)
  const not = [...new Set([...failed, ...is.refused])]
  const was = done.map((x) => x.did).join('; ')
  // the line that is shown in the chat has no room for all of them
  const short = done.length > 2 ? `Took back the ${done.length} things that were done` : `Took back: ${was}`
  return { text: `Taken back: ${was}.${not.length ? ` But not all of it could be: ${not.map((w) => w.replace(/\.$/, '')).join('; ')}. Read it again to see how it stands.` : ''}${is.waiting ? onItsWay() : ''}`, did: short, ...(not.length ? { wrong: true, not } : {}) }
}

/** What is here may still be coming, the first time that it is opened. */
const ready = (): Promise<boolean> =>
  new Promise((done) => {
    const is = () => useCp.getState().phase === 'ready'
    if (is()) return done(true)
    const over = () => {
      clearTimeout(slow)
      stop()
      done(is())
    }
    const stop = useCp.subscribe(() => is() && over())
    const slow = setTimeout(over, 20_000)
  })

/**
 * Do one of the things that it asked for. `lots`: what was done for each thing that was asked for, the one that this is for last, which is where
 * the way back of it goes.
 */
export async function run(name: string, input: unknown, means: Means, lots: Lot[]): Promise<Told> {
  const can = TOOLS[name]
  if (!can && name !== UNDO) return wrong(`There is no ${name} here.`)
  if (!(await ready())) return wrong('NOT done: what is in Certiphase has not been fetched, as there is no signal. Tell them that.')
  if (name === UNDO) return takeBack(lots)
  if (can.boss && !useCp.getState().me.boss) return wrong('NOT done: only the creator can do that.')
  const ways: (() => void)[] = []
  const d: Doing = { all: () => useCp.getState().all, means, back: (way) => void ways.push(way) }
  // a sentence that goes on after a list begins a line of its own
  const said = (x: Did): Told => ({ text: (typeof x.text === 'function' ? x.text() : x.text).replace(/\n (?=\S)/g, '\n').trim(), ...(x.did ? { did: typeof x.did === 'function' ? x.did() : x.did } : {}), ...(x.made ? { made: x.made } : {}), ...(x.pics?.length ? { pics: x.pics } : {}) })
  if (can.looks)
    try {
      return said(await can.run(bagOf(input), d))
    } catch (e) {
      return wrong(why(e))
    }
  const w = watch(may)
  try {
    const x = await can.run(bagOf(input), d)
    const is = await w.came(WAIT)
    if (is.refused.length) {
      // some of it is gone from the screen already, and the rest of it is no good without that
      goBack(ways)
      return wrong(`NOT done: the account would not have it. ${is.refused.join(' ')}`)
    }
    const told = said(x)
    if (ways.length) {
      if (!lots.length) lots.push({ done: [] })
      lots.at(-1)!.done.push({ did: told.did ?? name, ways })
    }
    return is.waiting ? { ...told, text: told.text + onItsWay() } : told
  } catch (e) {
    goBack(ways)
    await w.came(WAIT)
    return wrong(`NOT done. ${e instanceof No ? e.message : why(e)}`)
  } finally {
    w.off()
  }
}
