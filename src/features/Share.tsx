// Share with the client: choose what goes into their copy, look at it the way
// they will, and save it as one file to send them.

import { Check, Copy, Eye, FileDown, Send } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { safeName } from '../model/actions'
import { inOneLine } from '../model/address'
import { hasWords, onlyPaper } from '../model/arrange'
import { clientFile } from '../model/backup'
import { defaultShare, sameShare, sayShare, shareCounts, shareFor } from '../model/share'
import { useProject, useStore } from '../model/store'
import type { ID, Project, ProjectMeta, ShareOpts } from '../model/types'
import { APP_URL } from '../platform/install'
import { canSend, sendFile } from '../platform/send'
import { whoAsked } from '../try/state'
import { FindBox, Some } from '../ui/Arrange'
import { JobIcon } from '../ui/Kind'
import { Fold, Modal, Seg, Toggle } from '../ui/kit'
import { twice } from '../ui/lazy'

const ShareWith = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/ShareWith'))) : undefined

/** What was chosen stays with the job, so that nothing left out of a copy once goes in the next one by itself. */
export function keepShare(o: ShareOpts): void {
  const { project, mutate } = useStore.getState()
  if (project && !project.shared && !sameShare(shareFor(project), o)) mutate((d) => void (d.share = { ...o }), 'share')
}

/** What to say with the file: how to open it, in words that stand by themselves in an email or a message. */
const message = (job: string, builds: number, company: string) =>
  [
    `Here is your copy of ${builds > 1 ? `${job} and ${builds - 1} other building${builds > 2 ? 's' : ''}` : job}, to look round, search and keep.`,
    `1. Save the attached file.\n2. Open ${APP_URL}\n3. On the first screen press Bring in files, and choose the file.`,
    'It opens to look at only: nothing in it can be changed.',
    company,
  ]
    .filter(Boolean)
    .join('\n\n')

export function ShareView() {
  const p = useProject()
  const [file, setFile] = useState(false)
  if (!ShareWith)
    return (
      <div className="card col gap12">
        <div>
          <div className="bold" style={{ fontSize: 15 }}>
            A copy your client can look round, and cannot change
          </div>
          <p className="small muted" style={{ marginTop: 4 }}>
            They can walk the building in 3D, look anything up, read the results at every point and open the certificates. Prices are never in it.
          </p>
        </div>
        <AsFile p={p} />
      </div>
    )
  return (
    <>
      {p.example ? (
        <p className="small muted">This is an example, so it goes into nobody’s account. You can look at it as a customer would, or give it to somebody as a file.</p>
      ) : (
        <Suspense>
          <ShareWith />
        </Suspense>
      )}
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn" onClick={() => void useStore.getState().viewAsClient(true, shareFor(p))} data-tour="share-preview">
          <Eye size={16} /> See it as a customer will
        </button>
        <button className="btn" onClick={() => setFile(true)} data-tour="share-download">
          <FileDown size={16} /> Give it to somebody as a file
        </button>
      </div>
      {file && (
        <Modal title="A copy as a file" onClose={() => setFile(false)}>
          <div className="col gap12">
            <p className="small muted">For a customer who is not going to sign in. They can look round it but not change it, and prices are never in it.</p>
            <AsFile p={p} />
          </div>
        </Modal>
      )}
    </>
  )
}

/** One file with the customer's copy in it, or with several, and the words to send with it. */
function AsFile({ p }: { p: Project }) {
  const company = useStore((s) => s.settings.company)
  const [o, setO] = useState<ShareOpts>(() => shareFor(p))
  const [also, setAlso] = useState<ID[]>([])
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const words = message(p.name, also.length + 1, company.name)
  const phone = canSend('application/json', 'copy.json')
  const send = async () => {
    const { toast } = useStore.getState()
    const still = whoAsked()
    setBusy(true)
    keepShare(o)
    try {
      const { blob, builds, missed } = await clientFile([p.id, ...also], o)
      if (!still()) return
      const how = await sendFile(blob, `${safeName(p.client.name || p.name)}-for-the-client.eproject.json`, `${p.name} — your copy`, words)
      if (how === 'cancelled') return
      const left = missed ? ` ${missed === 1 ? 'One of the builds you ticked' : `${missed} of the builds you ticked`} could not be read, so it is not in the file.` : ''
      if (how === 'saved') toast(`${builds > 1 ? `${builds} builds have been saved into one file for the client.` : 'The client’s copy has been saved as a file.'}${left}`, left ? 9000 : undefined)
      else if (left) toast(`Sent.${left}`, 9000)
    } catch (e) {
      console.error(e)
      toast('The client’s copy could not be made. Nothing has been sent. Try again.', 7000)
    } finally {
      setBusy(false)
    }
  }
  const copy = () =>
    void navigator.clipboard
      ?.writeText(words)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2500)
      })
      .catch(() => useStore.getState().toast('It could not be copied here. Press on the message and choose Copy.'))
  return (
    <>
      <WhatGoes p={p} o={o} onChange={setO} start={!ShareWith} />
      <AlsoJobs p={p} client={p.client} value={also} onChange={setAlso} />
      <Fold title="How they open it" say={phone ? 'These words go with the file' : 'Words to send with the file'}>
        <p className="share-words">{words}</p>
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={copy}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy the message'}
        </button>
      </Fold>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn lg primary" onClick={() => void send()} disabled={busy} data-tour={ShareWith ? undefined : 'share-download'}>
          <Send size={18} /> {busy ? 'Making…' : `${phone ? 'Send' : 'Save'} ${also.length ? `the ${also.length + 1} builds` : 'the copy'}`}
        </button>
        {!ShareWith && (
          <button
            className="btn lg"
            onClick={() => {
              keepShare(o)
              void useStore.getState().viewAsClient(true, o)
            }}
            data-tour="share-preview"
          >
            <Eye size={18} /> See it as they will
          </button>
        )}
      </div>
      <p className="tiny faint" style={{ margin: 0 }}>
        A copy does not follow the build: when something changes, send them a new one.
      </p>
    </>
  )
}

/** What a customer will be able to see, in a line that opens out to choose it. */
export function WhatGoes({ p, o, onChange, start }: { p: Project; o: ShareOpts; onChange: (o: ShareOpts) => void; start?: boolean }) {
  const n = useMemo(() => shareCounts(p, o), [p, o])
  const set = (patch: Partial<ShareOpts>) => onChange({ ...o, ...patch })
  return (
    <Fold title="What they will see" say={`${sayShare(o, n)}.`} start={start} mark="share-what">
      <div className="col gap12">
        <div className="share-row">
          <div className="grow">
            <div className="bold">Certificates</div>
            <div className="tiny muted">
              {n.certs} to go{o.certs === 'issued' && n.drafts ? ` · ${n.drafts} not yet issued stay${n.drafts === 1 ? 's' : ''} with you` : ''}
            </div>
          </div>
          <Seg<ShareOpts['certs']>
            value={o.certs}
            onChange={(v) => set({ certs: v })}
            options={[
              { value: 'issued', label: 'Issued' },
              { value: 'all', label: 'All' },
              { value: 'none', label: 'None' },
            ]}
          />
        </div>
        <Toggle label={<Label title="Test results" text="The readings taken at each circuit, point and cable, as well as the design figures" />} checked={o.readings} onChange={(v) => set({ readings: v })} />
        <Toggle
          label={
            <Label
              title="Photos"
              text={
                !o.photos && n.printed
                  ? `Only the ${n.printed} printed with ${n.certs === 1 ? 'the certificate' : 'the certificates'}, always sent with ${n.certs === 1 ? 'it' : 'them'}`
                  : n.photos || n.photosKept
                    ? `${n.photos} to go${n.photosKept ? ` · ${n.photosKept} stay${n.photosKept === 1 ? 's' : ''} with you: marked to keep out, or on something that is not going` : ''}`
                    : 'None have been taken yet'
              }
            />
          }
          checked={o.photos}
          onChange={(v) => set({ photos: v })}
        />
        <Toggle label={<Label title="Remarks" text={n.remarks ? `${n.remarks} typed against the build, its rooms, circuits and items` : 'None have been typed yet'} />} checked={o.remarks} onChange={(v) => set({ remarks: v })} />
        <Toggle label={<Label title="Progress" text={n.stages ? `How far on each of the ${n.stages} stages is` : 'No stages have been set up yet'} />} checked={o.progress} onChange={(v) => set({ progress: v })} />
        {o.progress && n.days > 0 && <Toggle label={<Label title="The daily log" text={`${n.days} day${n.days === 1 ? '' : 's'} of who did what, and the hours`} />} checked={o.dayLog} onChange={(v) => set({ dayLog: v })} />}
        <p className="tiny muted" style={{ margin: 0 }}>
          {n.notes ? `${n.notes} note${n.notes === 1 ? '' : 's'} marked “client sees it” ${n.notes === 1 ? 'goes' : 'go'} as well. ` : ''}
          {n.private ? `${n.private} private note${n.private === 1 ? ' stays' : 's stay'} with you. ` : ''}Prices, quotes and invoices are never in it.
        </p>
        {!sameShare(o, defaultShare()) && (
          <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => onChange(defaultShare())}>
            As it started
          </button>
        )}
      </div>
    </Fold>
  )
}

/** Other jobs to go at the same time: a landlord can be given all of theirs at once. The ones that are theirs come first. */
export function AlsoJobs({ p, client, value, onChange }: { p: Project; client: { name: string; email?: string }; value: ID[]; onChange: (ids: ID[]) => void }) {
  const index = useStore((s) => s.index)
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  // what is on an example is made up, and is sent to nobody
  const others = useMemo(() => index.filter((m) => m.id !== p.id && !m.sharedBy && !m.from && !m.example && !onlyPaper(m)), [index, p.id])
  const theirs = useMemo(() => others.filter((m) => isFor(m, client)), [others, client])
  if (!others.length) return null
  const rest = others.filter((m) => !theirs.includes(m) && hasWords(q, `${m.name} ${m.clientName} ${m.siteAddress} ${m.postcode ?? ''}`))
  const every = theirs.length > 0 && theirs.every((m) => value.includes(m.id))
  const row = (m: ProjectMeta) => (
    <label key={m.id} className="share-pick">
      <input type="checkbox" checked={value.includes(m.id)} onChange={(e) => onChange(e.target.checked ? [...value, m.id] : value.filter((x) => x !== m.id))} />
      <JobIcon m={m} />
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="ellipsis bold" style={{ display: 'block' }}>
          {m.name}
        </span>
        <span className="ellipsis tiny muted" style={{ display: 'block' }}>
          {inOneLine(m.siteAddress, m.postcode) || m.clientName || 'No address yet'}
        </span>
      </span>
    </label>
  )
  return (
    <Fold title="Other builds to go with it" say={value.length ? `${value.length} ticked` : theirs.length ? `${theirs.length} more for ${client.name.trim() || 'them'}` : 'None'}>
      <div className="col gap8">
        {theirs.length > 1 && (
          <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => onChange(every ? value.filter((id) => !theirs.some((m) => m.id === id)) : [...new Set([...value, ...theirs.map((m) => m.id)])])}>
            <Check size={14} /> {every ? 'None of them' : `All ${theirs.length} for ${client.name.trim() || 'them'}`}
          </button>
        )}
        <Some rows={theirs}>{(rows) => rows.map(row)}</Some>
        {others.length > theirs.length &&
          (all || !theirs.length ? (
            <>
              {others.length - theirs.length > 6 && <FindBox value={q} onChange={setQ} placeholder="A name, an address, a postcode…" label="Search your other builds" />}
              <Some rows={rest} first={6} every={q}>
                {(rows) => rows.map(row)}
              </Some>
              {!rest.length && <p className="small muted">Nothing matches that.</p>}
            </>
          ) : (
            <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setAll(true)}>
              Builds for somebody else
            </button>
          ))}
      </div>
    </Fold>
  )
}

const plain = (x: string | undefined) => (x ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
/** Whether a job is for this customer, by their email or by their name. */
export const isFor = (m: Pick<ProjectMeta, 'client' | 'clientName'>, c: { name: string; email?: string }): boolean => (!!plain(c.email) && plain(m.client?.email) === plain(c.email)) || (!!plain(c.name) && plain(m.clientName) === plain(c.name))

function Label({ title, text }: { title: string; text: string }) {
  return (
    <span>
      <span className="bold" style={{ display: 'block' }}>
        {title}
      </span>
      <span className="tiny muted">{text}</span>
    </span>
  )
}
