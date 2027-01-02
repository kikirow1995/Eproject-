// Saving the documents to the Files app of a phone, or to a folder on a computer, each in the folder of its section: which of them, and how they get
// there. What is done, and what it is called, is the same in Certiphase (certiphase/data/filing.ts and certiphase/ui/saving.ts).

import { ArrowUpRight, FolderDown, Share } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useAccount } from '../account/state'
import { buildsToFile, docsToFile, SHORTCUT, SHORTCUT_LINK, STEPS, TOP, type Way } from '../certiphase/data/filing'
import type { Listed } from '../certiphase/model/doc'
import { lostSaid, useSaving, WAYS } from '../certiphase/ui/saving'
import { isExample } from '../model/demoid'
import { buildsHere } from '../model/docs'
import { useStore } from '../model/store'
import { canSend, sendFile } from '../platform/send'
import { Pick } from '../ui/Arrange'
import { Empty, Modal, Seg, Toggle } from '../ui/kit'
import { buildFile, fileFor } from './docs'
import './work.css'

const oops = (e: unknown) => {
  console.error(e)
  useStore.getState().toast(e instanceof Error && e.message ? e.message : 'That did not work. Try again.', 6000)
}

export default function SaveDocs({ docs, onClose }: { docs: readonly Listed[]; onClose: () => void }) {
  const index = useStore((s) => s.index)
  const who = useAccount((s) => s.me?.id) ?? 'here'
  // what is on one of the app's own examples is nobody's, and is left where it is
  const all = useMemo(() => {
    const real = new Set(index.filter((m) => !isExample(m)).map((m) => m.id))
    return [...docsToFile(docs.filter((d) => d.from === 'certiphase' || real.has(d.build ?? '')), (d) => fileFor(d)), ...buildsToFile(buildsHere(index), buildFile)]
  }, [docs, index])
  const s = useSaving({ who, all, share: canSend('application/zip', 'a.zip'), give: async (blob, name) => (await sendFile(blob, name, TOP)) !== 'cancelled', say: (words) => useStore.getState().toast(words, 5000), done: onClose })
  const [how, setHow] = useState(false)
  const { way, fresh, folders, only, list, at, made } = s
  const lost = made && lostSaid(made.lost)
  if (how) return <HowTo onClose={() => setHow(false)} />
  return (
    <Modal
      title="Save to Files"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Close
          </button>
          {made ? (
            <button className="btn primary" onClick={() => void s.save().catch(oops)}>
              <Share size={16} /> {s.label}
            </button>
          ) : (
            <button className="btn primary" disabled={!list.length || !!at} onClick={() => void s.prepare().catch(oops)}>
              <FolderDown size={16} /> {s.label}
            </button>
          )}
        </>
      }
    >
      {all.length ? (
        <div className="col gap12">
          <Seg
            value={fresh ? 'new' : 'all'}
            onChange={(v) => s.setFresh(v === 'new')}
            options={[
              { value: 'new', label: `New or changed ${s.left.length}` },
              { value: 'all', label: `Everything ${all.length}` },
            ]}
          />
          {s.ways.length > 1 && <Pick label="How to save them" value={way} onChange={s.setWay} options={s.ways.map((w: Way) => ({ value: w, label: WAYS[w].name }))} />}
          <p className="small muted">{WAYS[way].about}</p>
          {way === 'shortcut' &&
            (SHORTCUT_LINK ? (
              <a className="btn" href={SHORTCUT_LINK} target="_blank" rel="noreferrer">
                <ArrowUpRight size={16} /> Add the shortcut, once
              </a>
            ) : (
              <button className="btn" onClick={() => setHow(true)}>
                Set up the shortcut, once
              </button>
            ))}
          {way === 'each' ? (
            <div className="chip-row" role="group" aria-label="Which section">
              {folders.map((f) => (
                <button key={f} className={`find-chip ${f === only ? 'on' : ''}`} aria-pressed={f === only} onClick={() => s.setOnly(f)}>
                  {f} <b>{s.n(f)}</b>
                </button>
              ))}
            </div>
          ) : (
            <div className="col gap8">
              {folders.map((f) => (
                <Toggle key={f} label={`${f} (${s.n(f)})`} checked={!s.off.includes(f)} onChange={(yes) => s.setFolder(f, yes)} />
              ))}
            </div>
          )}
          {!list.length && <p className="note-line soft">{fresh ? 'All of these have been saved from this device already.' : 'Choose what to save.'}</p>}
          {made && made.left > 0 && (
            <p className="note-line soft">
              This is the first {made.files.length}. The other {made.left} can be saved straight after.
            </p>
          )}
          {lost && <p className="note-line">{lost}</p>}
          <p className="tiny faint">Each file is called what it is, its job number and a number of its own, such as CERT-CP-27-0042-1. Drafts are left out. A build is saved as a file that it can be opened from again here.</p>
        </div>
      ) : (
        <Empty icon={<FolderDown size={28} />} title="Nothing to save yet" text="Documents can be saved once they have been sent or issued." />
      )}
    </Modal>
  )
}

/** How the shortcut is put together on the phone, which is done once. */
const HowTo = ({ onClose }: { onClose: () => void }) => (
  <Modal
    title="Set up the shortcut"
    onClose={onClose}
    onBack={onClose}
    footer={
      <>
        <a className="btn" href="shortcuts://create-shortcut">
          <ArrowUpRight size={16} /> Open Shortcuts
        </a>
        <button className="btn primary" onClick={onClose}>
          Done
        </button>
      </>
    }
  >
    <div className="col gap12">
      <p className="small muted">This is done once on each iPhone or iPad. After that, {SHORTCUT} is on the Share sheet.</p>
      <ol className="how-steps">
        {STEPS.map(([does, more]) => (
          <li key={does}>
            <span className="bold">{does}</span>
            <span className="small muted">{more}</span>
          </li>
        ))}
      </ol>
      <p className="note-line soft">The first time that it is used, the phone asks whether it may save to Files. Choose Always Allow.</p>
    </div>
  </Modal>
)
