// Share with the client: choose what goes into their copy, look at it the way
// they will, and save it as one file to send them.

import { Check, Copy, Eye, FileCheck2, Lock, Send } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { safeName } from '../model/actions'
import { onlyPaper } from '../model/arrange'
import { clientFile } from '../model/backup'
import { defaultShare, shareCounts, type ShareOpts } from '../model/share'
import { useProject, useStore } from '../model/store'
import { APP_URL } from '../platform/install'
import { canSend, sendFile } from '../platform/send'
import { Seg, Toggle } from '../ui/kit'

const ShareWith = __ACCOUNTS__ ? lazy(() => import('../account/ShareWith')) : undefined

/** What was chosen for the job last looked at, so that going to see it as the client will and coming back does not change what is sent. */
let chosen: { id: string; o: ShareOpts; also: Record<string, boolean> } | undefined

/** What to say with the file: how to open it, in words that stand by themselves in an email or a message. */
const message = (job: string, builds: number, company: string) =>
  [
    `Here is your copy of ${builds > 1 ? `${job} and ${builds - 1} other building${builds > 2 ? 's' : ''}` : job}, to look round, search and keep.`,
    `1. Save the attached file.\n2. Open ${APP_URL}\n3. Choose Import on the first screen and pick the file.`,
    'It opens to look at only: nothing in it can be changed.',
    company,
  ]
    .filter(Boolean)
    .join('\n\n')

export function ShareView() {
  const p = useProject()
  const index = useStore((s) => s.index)
  const company = useStore((s) => s.settings.company)
  const [o, setO] = useState<ShareOpts>(() => (chosen?.id === p.id ? chosen.o : defaultShare()))
  const [also, setAlso] = useState<Record<string, boolean>>(() => (chosen?.id === p.id ? chosen.also : {}))
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    chosen = { id: p.id, o, also }
  }, [p.id, o, also])
  const [busy, setBusy] = useState(false)
  const n = useMemo(() => shareCounts(p, o), [p, o])
  // other jobs of one's own: a client with several buildings can be given them all in one file
  const others = index.filter((m) => m.id !== p.id && !m.sharedBy && !onlyPaper(m))
  const sameClient = (name: string) => !!name.trim() && name.trim().toLowerCase() === p.client.name.trim().toLowerCase()
  const picked = others.filter((m) => also[m.id])
  const set = (patch: Partial<ShareOpts>) => setO((x) => ({ ...x, ...patch }))

  const words = message(p.name, picked.length + 1, company.name)
  const phone = canSend('application/json', 'copy.json')

  const send = async () => {
    const { toast } = useStore.getState()
    setBusy(true)
    try {
      const { blob, builds, missed } = await clientFile([p.id, ...picked.map((m) => m.id)], o)
      const how = await sendFile(blob, `${safeName(p.client.name || p.name)}-for-the-client.eproject.json`, `${p.name} — your copy`, words)
      if (how === 'cancelled') return
      const left = missed ? ` ${missed === 1 ? 'One of the jobs you ticked' : `${missed} of the jobs you ticked`} could not be read, so it is not in the file.` : ''
      if (how === 'saved') toast(`${builds > 1 ? `${builds} jobs have been saved into one file for the client.` : 'The client’s copy has been saved as a file.'}${left}`, left ? 9000 : undefined)
      else if (left) toast(`Sent.${left}`, 9000)
    } catch (e) {
      console.error(e)
      toast('The client’s copy could not be made. Nothing has been sent. Please try again.', 7000)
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
      {!ShareWith && (
        <div className="card col gap12">
          <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
            <span className="tile-ico" style={{ color: 'var(--accent)', background: 'var(--accent-soft)' }}>
              <Lock size={20} />
            </span>
            <div className="grow">
              <div className="bold" style={{ fontSize: 15 }}>A copy your client can look round — and cannot change</div>
              <p className="small muted" style={{ marginTop: 4 }}>
                They can walk the building in 3D, look anything up and be taken straight to it, read the test results at every point, and open the certificates. Nothing in their copy can be edited{company.name ? `, and it carries ${company.name}’s name${company.logo ? ' and logo' : ''}` : ''}.
              </p>
            </div>
          </div>
        </div>
      )}

      {ShareWith && (
        <Suspense>
          <ShareWith o={o} also={picked.map((m) => m.id)} />
        </Suspense>
      )}

      <div className="card col gap12">
        <div className="section-title">{ShareWith ? 'What a customer sees' : 'What goes in it'}</div>
        <div className="share-row">
          <div className="grow">
            <div className="bold">Certificates</div>
            <div className="tiny muted">
              {n.certs} to go{o.certs === 'issued' && n.drafts ? ` · ${n.drafts} not yet issued stay with you` : ''}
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
        <Toggle label={<Label title="Test results" text="The readings taken at each circuit, point and cable — as well as the design figures" />} checked={o.readings} onChange={(v) => set({ readings: v })} />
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
        <Toggle label={<Label title="Remarks on items" text={`${n.remarks} remark${n.remarks === 1 ? '' : 's'} typed against rooms, circuits and items`} />} checked={o.remarks} onChange={(v) => set({ remarks: v })} />
        <Toggle label={<Label title="Progress" text={n.stages ? `How far on each of the ${n.stages} stages is` : 'No stages have been set up yet'} />} checked={o.progress} onChange={(v) => set({ progress: v })} />
        {o.progress && n.days > 0 && <Toggle label={<Label title="The daily log" text={`${n.days} day${n.days === 1 ? '' : 's'} of who did what, and the hours`} />} checked={o.dayLog} onChange={(v) => set({ dayLog: v })} />}
        <div className="issue info">
          <div>
            <b>
              {n.notes} note{n.notes === 1 ? '' : 's'} marked for the client {n.notes === 1 ? 'goes' : 'go'} with it.
            </b>{' '}
            {n.private ? `${n.private === 1 ? 'One other stays' : `Your other ${n.private} stay`} private — mark a note “client sees it” on the Notes screen to include it.` : 'Notes are private unless you mark them “client sees it”.'}
          </div>
        </div>
      </div>

      {others.length > 0 && (
        <div className="card col gap8">
          <div className="section-title">{ShareWith ? 'More than one job to send?' : 'More than one building for this client?'}</div>
          <div className="small muted">{ShareWith ? 'Tick any others to send as well, then pick who they are for.' : 'Tick any other builds to put in the same file.'} The client sees them listed together and can open each one.</div>
          {[...others]
            .sort((a, b) => Number(sameClient(b.clientName)) - Number(sameClient(a.clientName)))
            .map((m) => (
              <label key={m.id} className="share-pick">
                <input type="checkbox" checked={!!also[m.id]} onChange={(e) => setAlso((x) => ({ ...x, [m.id]: e.target.checked }))} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="ellipsis bold" style={{ display: 'block' }}>
                    {m.name}
                  </span>
                  <span className="ellipsis tiny muted" style={{ display: 'block' }}>
                    {m.siteAddress || m.clientName || 'No address yet'}
                  </span>
                </span>
                {sameClient(m.clientName) && <span className="chip accent">same client</span>}
              </label>
            ))}
        </div>
      )}

      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn lg" onClick={() => void useStore.getState().viewAsClient(true, o)} data-tour="share-preview">
          <Eye size={18} /> See it as the client will
        </button>
        <button className={`btn lg ${ShareWith ? '' : 'primary'}`} onClick={() => void send()} disabled={busy} data-tour="share-download">
          <Send size={18} /> {busy ? 'Making…' : `${phone ? 'Send' : 'Save'} the client’s copy${picked.length ? ` (${picked.length + 1} jobs)` : ''}`}
        </button>
      </div>

      <div className="card col gap8">
        <div className="section-title">{ShareWith ? 'Or send a customer a file' : 'How the client opens it'}</div>
        <ol className="steps">
          <li>{phone ? 'Send them the file, by email, message or however suits. The words below go with it.' : 'Send them the file, by email, message or however suits, with the words below.'}</li>
          <li>
            On the first screen they choose <b>Import</b> and pick the file.
          </li>
          <li>
            It opens read-only, under <b>Shared with you</b>, with your details on it.
          </li>
        </ol>
        <p className="share-words">{words}</p>
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={copy}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy the message'}
        </button>
        <div className="tiny faint">
          <FileCheck2 size={12} style={{ verticalAlign: -2 }} /> {ShareWith ? 'For somebody who is not going to sign in. ' : 'Everything is kept on the device it is used on — there is no online account. '}A copy does not update itself: when the job has moved on, or circuits have been added, save and send a new file and it takes the place of the old one.
        </div>
      </div>
    </>
  )
}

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
