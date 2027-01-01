// Notes, and jobs, shared with other engineers. What goes to them is the drawing with that one thing on it, to look at and to go
// and stand in (see model/shown.ts). The creator has everybody's without being sent them.

import { create } from 'zustand'
import { settingsOn } from '../model/company'
import { explainName, stepsOf } from '../model/explain'
import { pictureIds } from '../model/photos'
import { sharedBy } from '../model/share'
import { jobCalled, lookCopy, lookedAt, placeOfNote, type What, whereIs } from '../model/shown'
import { useStore, wayBack } from '../model/store'
import type { ID, Note, Project } from '../model/types'
import { db } from './api'
import { tidy } from './contacts'
import { clean } from './decide'
import { allUp, clearBeside, placeOf, putBeside } from './share'
import { useAccount } from './state'
import { countShown, openTheirs } from './sync'

export interface ShownLine {
  id: ID
  kind: What['kind']
  from_firm: ID
  job_id: ID
  item_id: ID
  to_email: string
  to_name: string
  by_name: string
  by_firm: string
  by_email: string
  job_name: string
  title: string
  place: string
  sent_at: string
  seen_at: string | null
}
const LINE = 'id,kind,from_firm,job_id,item_id,to_email,to_name,by_name,by_firm,by_email,job_name,title,place,sent_at,seen_at'

/** One from the creator's list of everybody's. */
export interface EveryLine {
  kind: What['kind']
  firm_id: ID
  firm: string
  of_mine: boolean
  job_id: ID
  job: string
  item: Pick<Note, 'id' | 'by' | 'created'> & Partial<Note> & { name?: string; ask?: ID; steps?: { name?: string; words?: string; done?: string }[] }
  made: string
}

interface Shown {
  /** Shared with whoever is signed in, the newest first. */
  mine?: ShownLine[]
  /** Shared by their company. */
  sent?: ShownLine[]
  every?: EveryLine[]
  /** Up to when the creator had looked at everybody's, as it was when the page was opened. */
  before?: string
  wrong?: boolean
}
export const useShown = create<Shown>(() => ({}))
// with somebody else signed in, there is nothing of the last one's to be seen
useAccount.subscribe((s, was) => s.me?.id !== was.me?.id && useShown.setState({ mine: undefined, sent: undefined, every: undefined, before: undefined, wrong: undefined }))

const fine = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

/** Look at what has been shared, both ways. With `every`, the creator's list of everybody's as well. */
export async function lookForShown(every = false): Promise<void> {
  const me = useAccount.getState().me
  if (!me?.firm) return
  try {
    const whole = every && me.role === 'creator'
    const [to, by, all, seen] = await Promise.all([
      db.from('shown').select(LINE).eq('to_email', me.email).eq('ready', true).order('sent_at', { ascending: false }).limit(300),
      db.from('shown').select(LINE).eq('from_firm', me.firm.id).order('sent_at', { ascending: false }).limit(500),
      whole ? db.rpc('every_note', { most: 800 }) : undefined,
      whole && useShown.getState().before === undefined ? db.from('profiles').select('notes_seen').eq('id', me.id).maybeSingle() : undefined,
    ])
    useShown.setState({ mine: fine(to) as ShownLine[], sent: fine(by) as ShownLine[], ...(all ? { every: fine(all) as EveryLine[] } : {}), ...(seen ? { before: fine(seen)?.notes_seen ?? new Date(Date.now() - 14 * 86400000).toISOString() } : {}), wrong: false })
  } catch (e) {
    console.warn('Shared jobs and notes could not be looked for:', e)
    useShown.setState({ wrong: true })
  }
}

/** Who has this one, of a job that is here. */
export const whoHas = (sent: readonly ShownLine[] | undefined, p: Pick<Project, 'id' | 'from'>, id: ID): ShownLine[] => (sent ?? []).filter((x) => x.item_id === id && x.job_id === (p.from?.id ?? p.id))
export const called = (x: Pick<ShownLine, 'to_name' | 'to_email'>): string => x.to_name || x.to_email
/** Who one is from, as it is said in a list. */
export const fromWho = (x: Pick<ShownLine, 'by_name' | 'by_firm' | 'by_email'>): string => [x.by_name, x.by_firm === x.by_name ? '' : x.by_firm].filter(Boolean).join(', ') || x.by_email

/** What it is called, what it says, and where it is. */
export function wordsOf(p: Project, what: What): { title: string; place: string; changed: string } | undefined {
  if (what.kind === 'note') {
    const n = p.notebook?.find((x) => x.id === what.id)
    return n && { title: n.text.trim().slice(0, 1000), place: placeOfNote(p, n).slice(0, 300), changed: n.updated ?? n.created }
  }
  const e = p.explains?.find((x) => x.id === what.id)
  return e && { title: explainName(e).slice(0, 1000), place: stepsOf(e), changed: e.updated ?? e.created }
}

/** Share it with somebody, or bring what they have up to date. `address`: they are to know where it is. */
export async function showTo(what: What, to: { email: string; name: string }, address = false): Promise<void> {
  const open = () => useStore.getState().own ?? useStore.getState().project
  const id = open()?.id
  if (!id) return
  await allUp([id])
  const p = open()
  const words = p?.id === id ? wordsOf(p, what) : undefined
  const by = p && sharedBy(settingsOn(p, useStore.getState().settings))
  const data = p && by && lookCopy(p, what, { ...by, name: by.name || useAccount.getState().me?.name || '' }, { address })
  if (!data || !words) throw new Error('That is no longer on the build.')
  const at = placeOf(id)
  const email = tidy(to.email)
  const row = { to_name: to.name.trim().slice(0, 200), job_name: [jobCalled(p), address && whereIs(p)].filter(Boolean).join(', ').slice(0, 300), title: words.title, place: words.place, data: clean({ ...data, id: at.id }) }
  const had = fine(await db.from('shown').select('id').eq('from_firm', at.firm).eq('job_id', at.id).eq('item_id', what.id).eq('to_email', email).maybeSingle()) as { id: ID } | null
  const one = had ?? (fine(await db.from('shown').insert({ ...row, kind: what.kind, from_firm: at.firm, job_id: at.id, item_id: what.id, to_email: email }).select('id').single()) as { id: ID })
  // the pictures first: they are told of it once it is all there
  await putBeside(`shown/${one.id}`, pictureIds({ ...data, certificates: [] } as unknown as Project))
  fine(await db.from('shown').update({ ...(had ? row : {}), ready: true }).eq('id', one.id))
  await lookForShown()
}

export async function stopShowing(x: Pick<ShownLine, 'id'>): Promise<void> {
  await clearBeside(`shown/${x.id}`)
  fine(await db.from('shown').delete().eq('id', x.id))
  await lookForShown()
}

/** Off the list of whoever it was shared with. */
export async function dropShown(x: Pick<ShownLine, 'id'>): Promise<void> {
  fine(await db.rpc('drop_shown', { item: x.id }))
  await lookForShown()
  await countShown()
}

/** Go to it: on the job itself where they have that, and otherwise on the drawing that came with it. */
export async function openShown(x: ShownLine, walk: boolean): Promise<void> {
  const me = useAccount.getState().me
  const st = useStore.getState()
  const from = wayBack(st)
  if (!x.seen_at && x.to_email === me?.email) {
    useShown.setState((s) => ({ mine: s.mine?.map((y) => (y.id === x.id ? { ...y, seen_at: new Date().toISOString() } : y)) }))
    void db.rpc('see_shown', { item: x.id }).then(() => countShown())
  }
  if (x.from_firm === me?.firm?.id && st.index.some((m) => !m.from && !m.sharedBy && m.id === x.job_id)) {
    await st.openProject(x.job_id)
    const p = useStore.getState().project
    const there = p?.id === x.job_id && (x.kind === 'note' ? p.notebook : p.explains)?.some((n) => n.id === x.item_id)
    if (there) {
      useStore.getState().setUi({ from })
      return toIt(x.kind, x.item_id, walk)
    }
  }
  const got = fine(await db.from('shown').select('data').eq('id', x.id).maybeSingle()) as { data: Project } | null
  if (!got) throw new Error('That has been taken back.')
  await useStore.getState().lookAt(lookedAt(got.data, x.id, { name: x.by_firm || x.by_name, email: x.by_email }, x.sent_at))
  toIt(x.kind, x.item_id, walk)
}

/** One of everybody's, for the creator: on the job that it is on. */
export async function openEvery(x: EveryLine, walk: boolean): Promise<void> {
  const from = wayBack(useStore.getState())
  await openTheirs({ id: x.firm_id, name: x.firm }, x.job_id)
  useStore.getState().setUi({ from })
  toIt(x.kind, x.item.id, walk)
}

function toIt(kind: What['kind'], id: ID, walk: boolean): void {
  const st = useStore.getState()
  const p = st.project
  if (!p) return
  if (kind === 'steps') {
    st.setUi({ screen: 'project', tab: 'jobs', explainId: id })
    // straight to the first scene that is not done, where there is a drawing to see it on: all of it is one press from there
    void import('../features/explaining').then((m) => m.openJob(id))
    return
  }
  const n = p.notebook?.find((x) => x.id === id)
  // one about the job as a whole, or on a job with nothing drawn, is only to be read
  if (!n || p.only || (n.on.t === 'job' && !n.at)) st.setUi({ screen: 'project', tab: 'notes', noteId: `n:${id}` })
  else st.goTo({ t: 'note', id }, walk)
}

/** The creator has looked at everybody's. */
export async function seenEvery(): Promise<void> {
  if (!useAccount.getState().written) return
  await db.rpc('seen_notes')
  useAccount.setState({ written: 0 })
}
