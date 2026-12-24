// What can be done with a job, or with several at once, from a list of them and without opening any. All of
// it can be taken back.

import { create } from 'zustand'
import { accountsOn } from '../account/config'
import { backupSome, exportProject } from '../model/backup'
import { archiveJobs, fileJobs, filingOf, makeFolder, pathName, pinJobs } from '../model/filing'
import { JOB_STATUS } from '../model/progress'
import { BIN_DAYS, readOnly, useStore } from '../model/store'
import type { Filing, ID, JobStatus, Project, ProjectMeta, Settings } from '../model/types'
import { confirmDialog } from '../ui/kit'
import { whatWentWrong } from './feedback'

const st = () => useStore.getState()
const count = (n: number) => `${n} job${n === 1 ? '' : 's'}`
const called = (list: readonly ProjectMeta[]) => (list.length === 1 ? list[0].name || 'The job' : count(list.length))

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

/** The list on the Jobs page, at a folder, at the archive, or with only some of them showing. */
export const showJobs = (at?: ID | 'away', only?: Parameters<ReturnType<typeof useStore.getState>['setUi']>[0]['jobsShow']) => st().setUi({ screen: 'jobs', jobsAt: at, jobsShow: only })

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
  st().toastWith(`Now called ${to}`, { label: 'Undo', run: () => run(changeJob(m.id, (d) => void (d.name = m.name)).then((ok) => ok && st().toast('Put back'))) })
}

export async function setStatus(list: readonly ProjectMeta[], to: JobStatus | undefined): Promise<void> {
  const did: ProjectMeta[] = []
  const put = (id: ID, s: JobStatus | undefined) => changeJob(id, (d) => void (s ? (d.status = s) : delete d.status))
  for (const m of list) if (m.status !== to && !m.sharedBy && (await put(m.id, to))) did.push(m)
  if (!did.length) return
  st().toastWith(`${called(did)}: ${to ? JOB_STATUS[to].label.toLowerCase() : 'stage taken off'}`, {
    label: 'Undo',
    run: () =>
      run(
        (async () => {
          for (const m of did) await put(m.id, m.status)
          st().toast('Put back')
        })(),
      ),
  })
}

export const backUp = (list: readonly ProjectMeta[]) => run(list.length === 1 ? exportProject(list[0].id) : backupSome(list.map((m) => m.id)))

export async function copyJob(m: ProjectMeta): Promise<void> {
  const had = new Set(st().index.map((x) => x.id))
  await st().duplicateProject(m.id)
  const made = st().index.find((x) => !had.has(x.id))
  if (made) st().toastWith(`${made.name} made`, { label: 'Open it', run: () => run(st().openProject(made.id)) })
}

/** To the page where a job is sent from. */
export const sendJob = (m: ProjectMeta) => run(st().openProject(m.id).then(() => st().setUi({ tab: 'more', moreView: 'share' })))

/** Ask, and then delete: gives back whether they went. */
export async function deleteJobs(list: readonly ProjectMeta[]): Promise<boolean> {
  const one = list.length === 1 ? list[0] : undefined
  const mine = list.filter((m) => !m.sharedBy)
  const from = accountsOn ? 'your account and every device you use' : 'this device'
  const text = one?.sharedBy
    ? 'This read-only copy will be removed from this device. Whoever shared it with you still has the job itself.'
    : one
      ? `The model, test results and certificates in this job will be removed from ${from}. You can bring it back from Recently deleted for ${BIN_DAYS} days.`
      : `The models, test results and certificates in them will be removed from ${mine.length ? from : 'this device'}. You can bring any of them back from Recently deleted for ${BIN_DAYS} days.`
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
