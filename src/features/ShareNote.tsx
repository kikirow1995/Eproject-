// Sharing one note, or one job. Where people sign in, it goes to another engineer inside the app, on the drawing it is about, for
// them to go to the place. And it can go as words, with its pictures, however suits: a text, WhatsApp, an email. Which build it is
// on is always said, and where that is unless it is not to be.

import { Copy, Send } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useAccount } from '../account/state'
import { explainName, picturesOf, stepsOf } from '../model/explain'
import { jobCalled, placeOfNote, whereIs } from '../model/shown'
import { useProject, useStore } from '../model/store'
import { getPicture } from '../platform/pictures'
import { copyWords } from '../ui/copy'
import { Modal, Toggle } from '../ui/kit'
import { doneSharing, useShareNote } from './shareNote'

const ShownTo = __ACCOUNTS__ ? lazy(() => import('../account/ShownTo')) : undefined

const asFile = async (id: string, n: number): Promise<File | undefined> => {
  const data = await getPicture(id).catch(() => undefined)
  if (!data) return undefined
  const blob = await (await fetch(data)).blob()
  return new File([blob], `photo-${n}.jpg`, { type: blob.type || 'image/jpeg' })
}

export default function ShareNote() {
  const what = useShareNote((s) => s.what)!
  const p = useProject()
  const role = useAccount((s) => s.me?.role)
  const [busy, setBusy] = useState(false)
  const [told, setTold] = useState<boolean>()
  const note = what.kind === 'note' ? p.notebook?.find((n) => n.id === what.id) : undefined
  const steps = what.kind === 'steps' ? p.explains?.find((e) => e.id === what.id) : undefined
  if (!note && !steps) return null
  const place = note ? placeOfNote(p, note) : ''
  const pics = note ? (p.photos ?? []).filter((x) => x.on.t === 'note' && x.on.id === note.id).map((x) => x.id) : picturesOf(steps!)
  const where = whereIs(p)
  const address = told ?? !!steps
  const called = [jobCalled(p), address && where].filter(Boolean).join(', ')
  const words = [
    ...(steps ? [called, explainName(steps)] : [note!.text.trim() || 'A note']),
    ...(steps?.say?.trim() ? [steps.say.trim()] : []),
    ...(steps ? steps.steps.map((s, i) => `${i + 1}. ${[s.name, s.words.trim()].filter(Boolean).join(': ')}`) : [[place, called].filter(Boolean).join(', ')]),
  ].join('\n')
  const canShare = typeof navigator.share === 'function' && window.top === window.self
  const send = async () => {
    setBusy(true)
    try {
      const files = (await Promise.all(pics.slice(0, 8).map((id, i) => asFile(id, i + 1)))).filter((f) => !!f)
      const all = { text: words, ...(files.length && navigator.canShare?.({ files }) ? { files } : {}) }
      await navigator.share(all)
    } catch (e) {
      // put away again without choosing anything
      if (!(e instanceof DOMException && e.name === 'AbortError')) useStore.getState().toast('It could not be shared from here. Copy it instead.', 6000)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={note ? 'Share this note' : 'Share this job'}
      onClose={doneSharing}
      footer={
        <button className="btn primary" onClick={doneSharing}>
          Done
        </button>
      }
    >
      <div className="col gap12">
        <div className="note-said">
          <div className="two-lines">{note ? note.text.trim() || 'Nothing written yet' : explainName(steps!)}</div>
          <div className="tiny muted">{note ? place || 'About the build as a whole' : [called, stepsOf(steps!)].join(' · ')}</div>
        </div>
        {where && <Toggle label="Tell them where it is" checked={address} onChange={setTold} />}
        {/* what is on an example is made up, and goes into nobody's account */}
        {ShownTo && !p.example && (role === 'creator' || role === 'engineer') && (
          <Suspense fallback={<p className="small muted">One moment…</p>}>
            <ShownTo what={what} address={told} onAddress={setTold} />
          </Suspense>
        )}
        <div className="col gap8">
          {role && !p.example && <div className="section-title">Another way</div>}
          <div className="row wrap gap8">
            {canShare && (
              <button className={`btn ${role ? '' : 'primary'}`} disabled={busy} onClick={() => void send()}>
                <Send size={16} /> {busy ? 'One moment…' : 'Text, WhatsApp, email…'}
              </button>
            )}
            <button className="btn" onClick={() => void copyWords(words)}>
              <Copy size={16} /> Copy the words
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
