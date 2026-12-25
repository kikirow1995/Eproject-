// The sheets that go with a list of jobs: what can be done with one, or with several at once; which folder
// they go in; and what can be done with a folder.

import { Archive, ArchiveRestore, CalendarDays, ChevronLeft, Copy, Download, Folder, FolderInput, FolderMinus, FolderPlus, ListChecks, Pencil, Pin, PinOff, Send, Trash2, UserRound } from 'lucide-react'
import { useState } from 'react'
import { accountsOn } from '../account/config'
import { underHeadings } from '../model/arrange'
import { bookedWord } from '../model/dates'
import { canMove, dropFolder, folderOf, folderTree, isAway, isPinned, isWithin, makeFolder, moveFolder, parentOf, pathName, renameFolder } from '../model/filing'
import { today } from '../model/ops'
import { clientNamed, clientsOf } from '../model/party'
import { JOB_STATUS, JOB_STATUSES } from '../model/progress'
import { useStore } from '../model/store'
import type { ID, JobStatus, ProjectMeta } from '../model/types'
import { Do, DoPick } from '../ui/Arrange'
import { confirmDialog, Field, Modal } from '../ui/kit'
import '../ui/arrange.css'
import { JobSheetHost } from './Booking'
import { ClientHost } from './Client'
import { archive, backUp, deleteJobs, fileThem, jobSheet, moveJobs, moveToNew, pin, renameJob, run, sendJob, setStatus, showClient, showJobs, shutJobMenu, useFiling, useJobMenu } from './jobs'

/** A name to type and a button beside it. */
function NameIt({ label, value, ok, placeholder, onOk, autoFocus }: { label: string; value?: string; ok: string; placeholder?: string; onOk: (name: string) => void; autoFocus?: boolean }) {
  const [name, setName] = useState(value ?? '')
  return (
    <form
      className="new-in"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) onOk(name.trim())
      }}
    >
      <Field label={label}>
        <input value={name} placeholder={placeholder} autoFocus={autoFocus} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      </Field>
      <button className="btn primary" disabled={!name.trim()}>
        {ok}
      </button>
    </form>
  )
}

/** Every folder there is, to pick one from. */
function Folders({ at, not, top, onPick }: { at?: ID | null; not?: ID; top: string; onPick: (id?: ID) => void }) {
  const f = useFiling()
  return (
    <div className="do-list one">
      <Do icon={<FolderMinus size={18} />} on={at === undefined} onClick={() => onPick(undefined)}>
        {top}
      </Do>
      {folderTree(f)
        .filter((x) => !not || canMove(f, not, x.id))
        .map((x) => (
          <div key={x.id} style={{ paddingLeft: Math.min(x.deep, 5) * 18 }}>
            <Do icon={<Folder size={18} />} on={at === x.id} onClick={() => onPick(x.id)}>
              {x.name}
            </Do>
          </div>
        ))}
    </div>
  )
}

/** What can be done with a job, or with several, and the other sheets about one: one of each for the whole app, asked for from any page (see jobs.ts). */
export function JobMenuHost() {
  const { of, step } = useJobMenu()
  const index = useStore((s) => s.index)
  const list = (of ?? []).flatMap((id) => index.find((m) => m.id === id) ?? [])
  return (
    <>
      <ClientHost />
      <JobSheetHost />
      {list.length > 0 && <JobMenu key={of!.join()} list={list} first={step} />}
    </>
  )
}

function JobMenu({ list, first }: { list: ProjectMeta[]; first?: 'move' }) {
  const f = useFiling()
  const index = useStore((s) => s.index)
  const [step, setStep] = useState<'menu' | 'move' | 'name'>(first ?? 'menu')
  const one = list.length === 1 ? list[0] : undefined
  const mine = list.filter((m) => !m.sharedBy)
  const pinned = list.every((m) => isPinned(f, m.id))
  const away = list.every((m) => isAway(f, m.id))
  const at = one ? folderOf(f, one.id) : list.every((m) => folderOf(f, m.id) === folderOf(f, list[0].id)) ? folderOf(f, list[0].id) : null
  const stage = mine.length && mine.every((m) => m.status === mine[0].status) ? (mine[0].status ?? '') : '-'
  const them = one ? 'it' : 'them'
  const theirs = one && !one.sharedBy && !one.from ? clientNamed(clientsOf(index), one.clientName) : undefined
  const and = (fn: () => void) => () => {
    shutJobMenu(true)
    fn()
  }
  const name = one ? one.name || 'This job' : `${list.length} jobs`
  return (
    <Modal
      title={step === 'move' ? `Where to keep ${one ? name : `these ${list.length}`}` : name}
      onClose={() => shutJobMenu()}
      footer={
        step === 'menu' || first ? undefined : (
          <button className="btn" onClick={() => setStep('menu')}>
            <ChevronLeft size={16} /> Back
          </button>
        )
      }
    >
      {step === 'menu' && (
        <div className="do-list">
          <Do icon={<FolderInput size={18} />} small={at ? `In ${pathName(f, at)}` : at === null ? 'In different folders' : 'Not in a folder'} onClick={() => setStep('move')} tour="job-move">
            Move to a folder
          </Do>
          {!away && (
            <Do icon={pinned ? <PinOff size={18} /> : <Pin size={18} />} onClick={and(() => pin(list, !pinned))}>
              {pinned ? 'Take the pin off' : 'Pin to the top'}
            </Do>
          )}
          {!!mine.length && (
            <DoPick<JobStatus | '' | '-'>
              icon={<ListChecks size={18} />}
              label={one ? 'Stage' : 'Put them all at'}
              say="Where the job has got to"
              value={stage}
              onChange={(to) => {
                shutJobMenu(true)
                if (to !== '-') run(setStatus(mine, to || undefined))
              }}
              options={[...(stage === '-' ? [{ value: '-' as const, label: 'Different' }] : []), { value: '', label: 'Not set' }, ...JOB_STATUSES.map((s) => ({ value: s.id, label: s.label }))]}
            />
          )}
          {one && !one.sharedBy && (
            <Do icon={<CalendarDays size={18} />} small={one.booked ? `Booked in for ${bookedWord(one.booked, today())}` : 'No day yet'} onClick={and(() => jobSheet({ does: 'book', job: one.id }))}>
              {one.booked ? 'Change the day' : 'Book it in'}
            </Do>
          )}
          {theirs && (
            <Do icon={<UserRound size={18} />} small={theirs.jobs.length === 1 ? 'Their job, certificates and quotes' : `${theirs.jobs.length} jobs, with their certificates and quotes`} onClick={and(() => showClient(theirs.name))}>
              Everything for {theirs.name}
            </Do>
          )}
          {one && !one.sharedBy && (
            <Do icon={<Pencil size={18} />} onClick={() => setStep('name')}>
              Rename it
            </Do>
          )}
          {one && !one.sharedBy && (
            <Do icon={<Send size={18} />} onClick={and(() => sendJob(one))}>
              {accountsOn ? 'Send it to a customer or an engineer' : 'Share it with the client'}
            </Do>
          )}
          {one && !one.sharedBy && (
            <Do icon={<Copy size={18} />} small="The same job at another place" onClick={and(() => jobSheet({ does: 'copy', job: one.id }))}>
              Make a copy of it
            </Do>
          )}
          <Do icon={<Download size={18} />} onClick={and(() => backUp(list))}>
            Save {them} to a file
          </Do>
          <Do icon={away ? <ArchiveRestore size={18} /> : <Archive size={18} />} small={away ? undefined : 'Out of the way, and never deleted'} onClick={and(() => archive(list, !away))}>
            {away ? 'Bring back from the archive' : 'Put in the archive'}
          </Do>
          <Do icon={<Trash2 size={18} />} bad onClick={and(() => run(deleteJobs(list)))}>
            Delete {them}
          </Do>
        </div>
      )}
      {step === 'name' && one && <NameIt label="Name of the job" value={one.name} ok="Save" autoFocus onOk={(x) => and(() => run(renameJob(one, x)))()} />}
      {step === 'move' && (
        <div className="col gap16">
          <NameIt label="In a new folder" placeholder="Such as a client, a year or a place" ok={`Put ${them} there`} onOk={(x) => and(() => moveToNew(list, x))()} />
          <Folders at={at} top="Not in a folder" onPick={(id) => and(() => moveJobs(list, id))()} />
        </div>
      )}
    </Modal>
  )
}

/** Ways of making folders for jobs that are in none, going by what is already known about them. */
export function waysToFile(loose: readonly ProjectMeta[]) {
  const by = (of: (m: ProjectMeta) => string | undefined) => {
    const named = loose.filter((m) => of(m))
    return underHeadings(named, (m) => ({ label: of(m)! })).map((g) => ({ name: g.label, jobs: g.rows.map((m) => m.id) }))
  }
  return [
    { id: 'client', label: 'One for each client', icon: <UserRound size={18} />, sets: by((m) => m.clientName.trim()) },
    { id: 'year', label: 'One for each year they were started', icon: <Folder size={18} />, sets: by((m) => (m.created || m.updated || '').slice(0, 4)) },
    { id: 'stage', label: 'One for each stage they have got to', icon: <ListChecks size={18} />, sets: by((m) => m.status && JOB_STATUS[m.status]?.label) },
  ].filter((w) => w.sets.length)
}

/** A new folder: named here, or several made at once for the jobs that are in none. */
export function NewFolder({ into, loose, onClose }: { into?: ID; loose: readonly ProjectMeta[]; onClose: () => void }) {
  const f = useFiling()
  const ways = loose.length > 1 ? waysToFile(loose) : []
  return (
    <Modal title={into ? `New folder in ${f.folders[into]?.name}` : 'New folder'} onClose={onClose}>
      <div className="col gap16">
        <NameIt
          label="What to call it"
          placeholder="Such as a client, a year or a place"
          ok="Add it"
          autoFocus
          onOk={(x) => {
            onClose()
            moveToNew([], x, into)
          }}
        />
        {ways.length > 0 && (
          <div className="col gap8">
            <div className="section-title" style={{ margin: 0 }}>
              Or have them made for you
            </div>
            <p className="small muted">For the {loose.length} jobs that are not in a folder. You can undo it, and change it afterwards.</p>
            <div className="do-list one">
              {ways.map((w) => (
                <Do
                  key={w.id}
                  icon={w.icon}
                  small={`${w.sets.length === 1 ? '1 folder' : `${w.sets.length} folders`}: ${w.sets
                    .slice(0, 3)
                    .map((x) => x.name)
                    .join(', ')}${w.sets.length > 3 ? '…' : ''}`}
                  onClick={() => {
                    onClose()
                    fileThem(w.sets, into)
                  }}
                >
                  {w.label}
                </Do>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

/** What can be done with a folder. */
export function FolderMenu({ id, onClose }: { id: ID; onClose: () => void }) {
  const f = useFiling()
  const index = useStore((s) => s.index)
  const here = useStore((s) => s.ui.jobsAt)
  const [step, setStep] = useState<'menu' | 'name' | 'move' | 'in'>('menu')
  const { changeSettings } = useStore.getState()
  const x = f.folders[id]
  if (!x || x.gone) return null
  const jobs = index.filter((m) => !isAway(f, m.id) && isWithin(f, m.id, id))
  const and = (fn: () => void) => {
    onClose()
    fn()
  }
  return (
    <Modal
      title={step === 'move' ? `Where to keep ${x.name}` : x.name}
      onClose={onClose}
      footer={
        step === 'menu' ? undefined : (
          <button className="btn" onClick={() => setStep('menu')}>
            <ChevronLeft size={16} /> Back
          </button>
        )
      }
    >
      {step === 'menu' && (
        <div className="do-list">
          <Do icon={<Pencil size={18} />} onClick={() => setStep('name')}>
            Rename the folder
          </Do>
          <Do icon={<FolderInput size={18} />} small={parentOf(f, id) ? `In ${pathName(f, parentOf(f, id))}` : undefined} onClick={() => setStep('move')}>
            Move it into another folder
          </Do>
          <Do icon={<FolderPlus size={18} />} onClick={() => setStep('in')}>
            New folder inside it
          </Do>
          {!!jobs.length && (
            <Do icon={<Archive size={18} />} onClick={() => and(() => archive(jobs, true))}>
              Put the {jobs.length === 1 ? 'job' : `${jobs.length} jobs`} in it in the archive
            </Do>
          )}
          <Do
            icon={<Trash2 size={18} />}
            bad
            small="The jobs in it are kept"
            onClick={() =>
              and(() =>
                run(
                  (async () => {
                    if (jobs.length && !(await confirmDialog(`Delete the folder “${x.name}”?`, `Only the folder goes. ${jobs.length === 1 ? 'The job in it is' : `The ${jobs.length} jobs in it are`} kept, and will be ${parentOf(f, id) ? `in ${pathName(f, parentOf(f, id))}` : 'with the ones that are not in a folder'}.`))) return
                    const up = parentOf(f, id)
                    changeSettings(`${x.name} deleted. ${jobs.length ? 'The jobs in it are still here' : 'It was empty'}`, (s) => dropFolder(s, id))
                    if (here === id) showJobs(up)
                  })(),
                ),
              )
            }
          >
            Delete the folder
          </Do>
        </div>
      )}
      {step === 'name' && <NameIt label="Name of the folder" value={x.name} ok="Save" autoFocus onOk={(name) => and(() => changeSettings(`Now called ${name}`, (s) => renameFolder(s, id, name)))} />}
      {step === 'in' && <NameIt label={`New folder in ${x.name}`} ok="Add it" autoFocus onOk={(name) => and(() => changeSettings(`${name} added`, (s) => void makeFolder(s, name, id)))} />}
      {step === 'move' && <Folders at={parentOf(f, id)} not={id} top="Not inside any other" onPick={(to) => and(() => changeSettings(to ? `${x.name} moved into ${f.folders[to].name}` : `${x.name} moved to the top`, (s) => moveFolder(s, id, to)))} />}
    </Modal>
  )
}
