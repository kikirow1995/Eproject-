// What can be done with a job, or with several at once, from a list of them and without opening any. All of
// it can be taken back.

import { create } from 'zustand'
import { accountsOn } from '../account/config'
import { useAccount } from '../account/state'
import type { Bring } from '../model/again'
import { today, tradeOf } from '../model/basics'
import { bookedWord } from '../model/dates'
import { archiveJobs, fileJobs, filingOf, makeFolder, pathName, pinJobs } from '../model/filing'
import { paperId, papersOf, putBack, setDone, setStage, startAgain } from '../model/job'
import { book, fillJob, startName, type JobStart } from '../model/jobstart'
import { JOB_STATUS, moveOn } from '../model/progress'
import { BIN_DAYS, readOnly, useStore, wayBack, type UI } from '../model/store'
import type { Booked, Filing, ID, JobStatus, Party, Project, ProjectMeta, Quote, Settings } from '../model/types'
import { confirmDialog } from '../ui/kit'
import { fetched } from '../ui/lazy'
import { whatWentWrong } from './feedback'

const st = () => useStore.getState()
const count = (n: number) => `${n} build${n === 1 ? '' : 's'}`
const called = (list: readonly ProjectMeta[]) => (list.length === 1 ? list[0].name || 'The build' : count(list.length))

/** Whether whoever is here has work of their own to do in the app, or nobody has said yet who they are. A customer only has builds to look at, and what the work is done with is not fetched ahead for them. */
export const worksHere = (): boolean => useAccount.getState().me?.role !== 'customer'

/** Never let something that failed pass in silence. */
export const run = (work: Promise<unknown>) =>
  void work.catch((e: unknown) => {
    console.error(e)
    st().toast(whatWentWrong(e), 7000)
  })

/** Where jobs are kept, as a value that stays the same until it is changed. */
export const useFiling = (): Filing => useStore((s) => filingOf(s.settings))

/** The menu of what can be done, and which jobs it is about. */
export const useJobMenu = create<{ of?: ID[]; step?: 'move'; /** Goes up by one each time something in it is done. */ did: number }>(() => ({ did: 0 }))
export const jobMenu = (of: ID[], step?: 'move') => useJobMenu.setState({ of, step })
export const shutJobMenu = (did = false) => useJobMenu.setState((s) => ({ of: undefined, step: undefined, did: s.did + (did ? 1 : 0) }))

/** Whose page is up: everything there is for one client. */
export const useClientPage = create<{ name?: string }>(() => ({}))
export const showClient = (name: string) => useClientPage.setState({ name })
export const shutClient = () => useClientPage.setState({ name: undefined })

/** A sheet about one job over whatever page is up: the day it is booked in for, a copy of it, or word to the client that a test is due. */
export interface JobSheet {
  does: 'book' | 'copy' | 'tell'
  job: ID
  cert?: ID
  /** The line it came from in the list of what there is to do, put away once it is done. */
  line?: string
}
export const useJobSheet = create<{ up?: JobSheet }>(() => ({}))
export const jobSheet = (up: JobSheet) => useJobSheet.setState({ up })
export const shutJobSheet = () => useJobSheet.setState({ up: undefined })

/** The part of the settings to arrive at, already open. */
export type SettingsPart = 'company' | 'people' | 'instruments' | 'money' | 'prices' | 'certs' | 'looks' | 'device'
export const useSettingsAt = create<{ part?: SettingsPart }>(() => ({}))
export function openSettings(part?: SettingsPart): void {
  useSettingsAt.setState({ part })
  st().jump({ screen: 'settings' })
}

/** The day's log is to come up as soon as this job is on the screen. */
export const useLogging = create<{ job?: ID }>(() => ({}))
/** A photo, or a day in the daily log, to be brought up as soon as the page it is on is there: it has been looked for by name. */
export const useSought = create<{ id?: ID }>(() => ({}))

/** Say what was done to jobs that may not be open, with a way back. */
const didIt = (words: string, back: () => Promise<unknown>) => st().toastWith(words, { label: 'Undo', run: () => run(back().then(() => st().toast('Put back'))) })
/** One after another, as each is read, changed and kept. */
async function each(list: readonly ProjectMeta[], fn: (m: ProjectMeta) => Promise<unknown>): Promise<void> {
  for (const m of list) await fn(m)
}

/** Change a job where it is kept, whether or not it is the one that is open. */
export async function changeJob(id: ID, fn: (d: Project) => void): Promise<boolean> {
  if ((st().own ?? st().project)?.id !== id) return st().changeOther(id, fn)
  const stuck = readOnly(st())
  // where nothing can be changed, it is this that says so
  st().mutate(fn)
  if (stuck) return false
  await st().save()
  return true
}

/** Open a job at one of its pages, with a way straight back to here. */
export async function openAt(id: ID, ui: Partial<UI> = {}): Promise<boolean> {
  const from = wayBack(st())
  const here = () => (st().own ?? st().project)?.id === id
  if (!here()) await st().openProject(id)
  if (!here()) return false
  st().setUi({ screen: 'project', ...ui, from })
  return true
}
export const openCert = (job: ID, certId: ID) => openAt(job, { tab: 'certs', certId })
export async function logToday(job: ID): Promise<void> {
  if (await openAt(job, { tab: 'progress' })) useLogging.setState({ job })
}

/** The list on the Jobs page, at a folder, at the archive, or with only some of them showing. */
export const showJobs = (at?: ID | 'away', only?: UI['jobsShow'], side = st().ui.jobsSide) => st().setUi({ screen: 'jobs', jobsAt: at, jobsShow: only, jobsSide: side })

// ───────────────────────── where they are kept ─────────────────────────

const change = (words: string, fn: (s: Settings) => void) => st().changeSettings(words, fn)

export function moveJobs(list: readonly ProjectMeta[], into?: ID): void {
  const f = filingOf(st().settings)
  change(
    into ? `${called(list)} moved to ${pathName(f, into)}` : `${called(list)} taken out of ${list.length === 1 ? 'its folder' : 'their folders'}`,
    (s) => fileJobs(
      s,
      list.map((m) => m.id),
      into,
    ),
  )
}

/** A folder made and the jobs put in it, in one go. */
export function moveToNew(list: readonly ProjectMeta[], name: string, into?: ID): void {
  change(list.length ? `${called(list)} moved to ${name.trim()}` : `${name.trim()} added`, (s) => {
    const id = makeFolder(s, name, into)
    fileJobs(
      s,
      list.map((m) => m.id),
      id,
    )
  })
}

export const pin = (list: readonly ProjectMeta[], on: boolean) =>
  change(on ? `${called(list)} pinned to the top` : `${called(list)} no longer pinned`, (s) =>
    pinJobs(
      s,
      list.map((m) => m.id),
      on,
    ),
  )

export const archive = (list: readonly ProjectMeta[], on: boolean) =>
  change(on ? `${called(list)} put in the archive` : `${called(list)} brought back from the archive`, (s) =>
    archiveJobs(
      s,
      list.map((m) => m.id),
      on,
    ),
  )

/** Folders made to suit the jobs there are, and each job put in its own. */
export function fileThem(sets: readonly { name: string; jobs: readonly ID[] }[], into?: ID): void {
  const n = sets.reduce((a, x) => a + x.jobs.length, 0)
  change(`${count(n)} put in ${sets.length === 1 ? '1 folder' : `${sets.length} folders`}`, (s) => {
    for (const x of sets) fileJobs(s, x.jobs, makeFolder(s, x.name, into))
  })
}

// ───────────────────────── the jobs themselves ─────────────────────────

export async function renameJob(m: ProjectMeta, name: string): Promise<void> {
  const to = name.trim()
  if (!to || to === m.name) return
  if (!(await changeJob(m.id, (d) => void (d.name = to)))) return
  didIt(`Now called ${to}`, () => changeJob(m.id, (d) => void (d.name = m.name)))
}

/** Booked in for a day, or for no day after all, with nothing said about it. The job is then as far on as being booked in, if it was not already. */
export const setBooked = (m: Pick<ProjectMeta, 'id'>, on: Booked | undefined): Promise<boolean> =>
  changeJob(m.id, (d) => {
    book(d, on)
    if (on) moveOn(d, 'booked')
  })
export async function bookIn(m: ProjectMeta, on: Booked | undefined): Promise<void> {
  if (await setBooked(m, on))
    didIt(on ? `${called([m])} is booked in for ${bookedWord(on, today())}` : `${called([m])} is no longer booked in`, () =>
      changeJob(m.id, (d) => {
        book(d, m.booked)
        if (m.status) d.status = m.status
        else delete d.status
      }),
    )
}

/** A note ticked off from outside its job. */
export async function noteDone(m: ProjectMeta, note: ID): Promise<void> {
  if (await changeJob(m.id, (d) => setDone(d, note, true))) didIt('Done', () => changeJob(m.id, (d) => setDone(d, note, false)))
}

/** What was put right for a client on one job, put right on these too. */
export async function changeClient(list: readonly ProjectMeta[], to: Partial<Party>): Promise<void> {
  const did: ProjectMeta[] = []
  for (const m of list) if (await changeJob(m.id, (d) => void Object.assign(d.client, to))) did.push(m)
  const had = (m: ProjectMeta) => Object.fromEntries(Object.keys(to).map((k) => [k, m.client?.[k as keyof Party] ?? '']))
  if (did.length) didIt(`${called(did)} changed too`, () => each(did, (m) => changeJob(m.id, (d) => void Object.assign(d.client, had(m)))))
}

export async function setStatus(list: readonly ProjectMeta[], to: JobStatus | undefined): Promise<void> {
  const did: ProjectMeta[] = []
  // the invoices that are paid along with it, as they were
  const was = new Map<ID, Quote[]>()
  for (const m of list) {
    if (m.status === to || m.sharedBy) continue
    const done = await changeJob(m.id, (d) => {
      const had = JSON.parse(JSON.stringify(papersOf(d))) as Quote[]
      const paid = setStage(d, to, tradeOf(st().settings)).map(paperId)
      was.set(m.id, had.filter((q) => paid.includes(paperId(q))))
    })
    if (done) did.push(m)
  }
  const paid = did.flatMap((m) => was.get(m.id)!)
  const too = paid.length === 1 ? `, with invoice ${paid[0].invoice!.number}` : paid.length ? `, with ${paid.length} invoices` : ''
  if (did.length)
    didIt(`${called(did)}: ${to ? JOB_STATUS[to].label.toLowerCase() : 'stage taken off'}${too}`, () =>
      each(did, (m) =>
        changeJob(m.id, (d) => {
          for (const q of was.get(m.id)!) putBack(d, q)
          if (m.status) d.status = m.status
          else delete d.status
        }),
      ),
    )
}

export const backUp = (list: readonly ProjectMeta[]) => run(fetched(() => import('../model/backup')).then((m) => (list.length === 1 ? m.exportProject(list[0].id) : m.backupSome(list.map((x) => x.id)))))

/** A new job from what was filled in for it, opened. `into`: the folder it goes in. Gives back which it is, once it is there. */
export async function startJob(v: JobStart, into?: ID): Promise<{ id: ID; name: string } | undefined> {
  let made: ID | undefined
  await st().createProject(v.name.trim() || startName(v), false, v.kind === 'none' ? 'certs' : v.kind, (p) => {
    fillJob(p, v)
    made = p.id
    if (into) st().setSettings((s) => fileJobs(s, [p.id], into))
  })
  const p = st().project
  return p && p.id === made ? { id: p.id, name: p.name } : undefined
}

/** The same job again at another place, with only what was asked for of what belongs to the first one. */
export async function copyJob(m: ProjectMeta, v: JobStart, bring: Bring): Promise<void> {
  // a real job that is begun from an example is not called one
  const name = v.name.trim() || startName(v) || (m.example ? 'Untitled build' : `${m.name} (copy)`)
  const id = await st().duplicateProject(m.id, (p) => {
    startAgain(p, bring)
    fillJob(p, v)
    p.name = name
  })
  if (id) st().toastWith(`${name} made`, { label: 'Open it', run: () => run(st().openProject(id)) })
}

/** To the page where a job is sent from. */
export const sendJob = (m: ProjectMeta) => run(st().openProject(m.id).then(() => st().setUi({ tab: 'more', moreView: 'share' })))

/** Ask, and then delete: gives back whether they went. */
export async function deleteJobs(list: readonly ProjectMeta[]): Promise<boolean> {
  const one = list.length === 1 ? list[0] : undefined
  const mine = list.filter((m) => !m.sharedBy)
  const from = accountsOn ? 'your account and every device you use' : 'this device'
  // the account sees to that by itself, and gives it back to them if the job is put back
  const theirs = accountsOn && mine.length ? ` A customer who has a copy of ${mine.length === 1 ? 'it' : 'one'} stops seeing it, until it is put back.` : ''
  const text = one?.sharedBy
    ? 'This read-only copy will be removed from this device. Whoever shared it with you still has the build itself.'
    : one
      ? `The drawing, test results and certificates in this build will be removed from ${from}. You can bring it back from Recently deleted for ${BIN_DAYS} days.${theirs}`
      : `The drawings, test results and certificates in them will be removed from ${mine.length ? from : 'this device'}. You can bring any of them back from Recently deleted for ${BIN_DAYS} days.${theirs}`
  if (!(await confirmDialog(one ? `Delete “${one.name}”?` : `Delete ${count(list.length)}?`, text))) return false
  for (const m of list) await st().binProject(m.id)
  const keys = list.flatMap((m) => st().bin.find((x) => x.meta.id === m.id)?.key ?? [])
  if (keys.length)
    st().toastWith(`${called(list)} deleted`, {
      label: 'Undo',
      run: () =>
        run(
          (async () => {
            for (const k of keys) await st().unbin(k)
            st().toast('Brought back')
          })(),
        ),
    })
  return true
}
