// A new quote or invoice: for a job, picked from a list, or straight to somebody there is no job for. Every one there is, is on the page of
// documents (Documents.tsx).

import { Building2, ChevronRight, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { onlyPaper } from '../model/arrange'
import { clientNamed, noParty, underName } from '../model/party'
import type { PaperKind } from '../model/papers'
import { unquoted } from '../model/quotefor'
import { useStore } from '../model/store'
import type { ID, Party, ProjectMeta } from '../model/types'
import { FindBox, Some } from '../ui/Arrange'
import { Modal, Seg, Text, Toggle } from '../ui/kit'
import { startPaper } from './papers'
import { useAllClients, WhoBox } from './Who'
import './work.css'

/** A job in a list to pick from. */
const JobWords = ({ m }: { m: ProjectMeta }) => (
  <>
    <span className="paper-words">
      <span className="bold two-lines">{m.name}</span>
      <span className="tiny muted two-lines">{underName(m, true)}</span>
    </span>
    {!!m.papers?.length && <span className="tiny muted nowrap">{m.papers.length === 1 ? 'has 1' : `has ${m.papers.length}`}</span>}
  </>
)

/** What a new one is for: a job, picked from a list, or somebody there is no job for. */
export function NewPaper({ kind: first, job, client, who: given, onClose }: { kind: PaperKind; job?: ID; /** The name of who it is for, where that is known already. */ client?: string; /** The same, for somebody who may be on no job yet. */ who?: Party; onClose: () => void }) {
  const index = useStore((s) => s.index)
  const here = useStore((s) => (s.ui.screen === 'project' && s.project && !s.project.shared ? s.project.id : undefined))
  const list = useAllClients()
  const theirs = useMemo(() => (client || given?.name ? clientNamed(list, client || given!.name) : undefined), [list, client, given])
  const jobs = (theirs?.jobs ?? (given ? [] : index)).filter((m) => !m.sharedBy && (!onlyPaper(m) || m.id === job))
  const [kind, setKind] = useState(first)
  const [way, setWay] = useState<'job' | 'client'>(jobs.length ? 'job' : 'client')
  const [picked, setPicked] = useState<ID | undefined>(() => [job, here].find((id) => id && jobs.some((m) => m.id === id)))
  /** The list of jobs is up. Once one is picked it goes, and the rest of the dialog is no longer below the end of it. */
  const [looking, setLooking] = useState(!picked)
  const [typed, setTyped] = useState('')
  const [title, setTitle] = useState('')
  const [who, setWho] = useState<Party>(() => (theirs ? { name: theirs.name, email: theirs.email, phone: theirs.phone, address: theirs.address, postcode: theirs.postcode } : (given ?? noParty())))
  const [busy, setBusy] = useState(false)
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  const found = jobs.filter((m) => words.every((w) => `${m.name} ${m.siteAddress} ${m.clientName} ${m.ref}`.toLowerCase().includes(w)))
  const the = jobs.find((m) => m.id === picked)
  const what = kind === 'invoice' ? 'invoice' : 'quote'
  // what is shown on the drawing that is open, and on no quote yet
  const project = useStore((s) => s.project)
  const shown = kind === 'quote' && way === 'job' && picked && project?.id === picked ? unquoted(project).map((w) => w.id) : []
  const [forShown, setForShown] = useState(true)
  const ready = way === 'job' ? !!picked : !!(who.name.trim() || who.email.trim() || title.trim())

  const start = async () => {
    setBusy(true)
    try {
      if (await startPaper(kind, way === 'job' ? { job: picked, title, ...(forShown ? { shown } : {}) } : { who, title })) return onClose()
    } catch (e) {
      console.error(e)
      useStore.getState().toast('That did not work. Try again.')
    }
    setBusy(false)
  }
  return (
    <Modal
      title={`New ${what}`}
      onClose={onClose}
      draft={way === 'client'}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!ready || busy} onClick={() => void start()} data-tour="paper-start">
            {busy ? 'Opening…' : `Start the ${what}`}
          </button>
        </>
      }
    >
      <div className="col gap12">
        <Seg
          value={kind}
          onChange={setKind}
          options={[
            { value: 'quote', label: 'A quote' },
            { value: 'invoice', label: 'An invoice' },
          ]}
        />
        {jobs.length > 0 && (
          <div className="grid c2 kind-two">
            <button className={`card click kind-card ${way === 'job' ? 'sel' : ''}`} aria-pressed={way === 'job'} onClick={() => setWay('job')}>
              <Building2 size={20} />
              <span className="bold">For a build</span>
              <span className="small muted">Choose one of yours.</span>
            </button>
            <button className={`card click kind-card ${way === 'client' ? 'sel' : ''}`} aria-pressed={way === 'client'} onClick={() => setWay('client')}>
              <UserRound size={20} />
              <span className="bold">Straight to a client</span>
              <span className="small muted">No build and no account needed.</span>
            </button>
          </div>
        )}
        {way === 'job' ? (
          <>
            {the && !looking ? (
              <>
                <div className="pick-jobs">
                  <button className="pick-job on" onClick={() => setLooking(true)} title="Choose another build">
                    <JobWords m={the} />
                    <span className="chip accent">Change</span>
                  </button>
                </div>
                <Text label="What it is for" value={title} placeholder={`Leave empty to use ${shown.length && forShown ? 'what is shown on the drawing' : 'the name of the build'}`} onChange={setTitle} />
                {shown.length > 0 && <Toggle label={`Price the ${shown.length === 1 ? 'thing' : `${shown.length} things`} proposed on the drawing`} checked={forShown} onChange={setForShown} />}
              </>
            ) : (
              <>
                {jobs.length > 5 && <FindBox value={typed} onChange={setTyped} placeholder="Its name, address or client" label="Find a build" />}
                <div className="pick-jobs" aria-label="Which build">
                  <Some rows={found} first={8} every={typed}>
                    {(rows) =>
                      rows.map((m) => (
                        <button
                          key={m.id}
                          className={`pick-job ${picked === m.id ? 'on' : ''}`}
                          onClick={() => {
                            setPicked(m.id)
                            setLooking(false)
                            setTyped('')
                          }}
                        >
                          <JobWords m={m} />
                          <ChevronRight size={17} color="var(--muted)" />
                        </button>
                      ))
                    }
                  </Some>
                  {!found.length && <p className="small muted">No build matches that.</p>}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <Text label="What it is for" value={title} placeholder="Such as: new cooker circuit" onChange={setTitle} />
            <WhoBox label="Client" folded value={who} onChange={setWho} />
            <p className="tiny faint">All of it can be filled in or changed later. If it turns into a proper job, you can draw it from there.</p>
          </>
        )}
      </div>
    </Modal>
  )
}
