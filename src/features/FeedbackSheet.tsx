// Saying that something in the app is wrong, or could be better.

import { Camera, Copy, Send, Share, X } from 'lucide-react'
import { useState } from 'react'
import { twoApps, useAccount } from '../account/state'
import { useStore } from '../model/store'
import { readPicture } from '../platform/pictures'
import { Modal, Seg, Select, Text } from '../ui/kit'
import { copyWords } from '../ui/copy'
import { type Feedback, type FeedbackKind, inWords, KINDS, MOST_PICS, PLACES, thisDevice, useTelling } from './feedback'
import './work.css'

/** Off to the creator's account. Only there where people sign in. */
const send = async (x: Feedback): Promise<boolean> => (__ACCOUNTS__ ? (await import('../account/feedback')).sendFeedback(x) : false)

export default function FeedbackSheet() {
  const role = useAccount((s) => s.me?.role)
  const both = useAccount((s) => twoApps(s.me))
  const draft = useTelling((s) => s.draft)!
  const trouble = useTelling((s) => s.trouble) ?? ''
  const [device] = useState(thisDevice)
  const [busy, setBusy] = useState(false)
  const { toast, toastWith, setUi } = useStore.getState()
  const set = (x: Partial<typeof draft>) => useTelling.setState({ draft: { ...draft, ...x } })
  const shut = () => useTelling.setState({ up: false })
  const all: Feedback = { ...draft, device, trouble }
  const ready = !!draft.words.trim()
  const places = PLACES.filter((x) => (role === 'customer' ? x.theirs : !x.boss || role === 'creator')).map((x) => x.name)
  const text = inWords({ ...all, pics: undefined })
  const canShare = !role && typeof navigator.share === 'function' && window.top === window.self

  const add = async (files: File[]) => {
    const pics = [...draft.pics]
    for (const f of files.slice(0, MOST_PICS - pics.length)) {
      try {
        // the words on a screen have to stay sharp enough to read
        pics.push((await readPicture(f, 1800, 0.82)).data)
      } catch {
        toast(`${f.name || 'That file'} could not be read as a picture.`)
      }
    }
    set({ pics })
  }
  const go = async () => {
    setBusy(true)
    try {
      const gone = await send(all)
      useTelling.setState({ up: false, draft: undefined })
      toastWith(gone ? 'Sent. Thank you: any answer will be on the Feedback page.' : 'Kept. It goes by itself when there is a signal.', { label: 'Look', run: () => setUi({ screen: 'feedback' }) })
    } catch {
      toast('That could not be kept on this device. Copy what you have written before you leave this page.', 8000)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={both ? 'Something about EProject' : 'Something about the app'}
      onClose={shut}
      footer={
        <>
          <button className="btn" onClick={shut}>
            Not now
          </button>
          {role ? (
            <button className="btn primary" disabled={busy || !ready} onClick={() => void go()} data-tour="feedback-send">
              <Send size={16} /> {busy ? 'Sending…' : 'Send it'}
            </button>
          ) : (
            <>
              {canShare && (
                <button className="btn" disabled={!ready} onClick={() => void navigator.share({ title: 'EProject', text }).catch(() => {})}>
                  <Share size={16} /> Send it
                </button>
              )}
              <button className="btn primary" disabled={!ready} onClick={() => void copyWords(text, 'Copied. Paste it into a message to whoever gave you the app.')}>
                <Copy size={16} /> Copy it
              </button>
            </>
          )}
        </>
      }
    >
      <div className="col gap12">
        <p className="small muted">
          {role === 'customer' ? 'This goes to whoever runs the app. For anything to do with your electrics, get in touch with your electrician.' : both ? 'This is about EProject. For anything about Certiphase, use Give feedback there: it comes to the same list, marked as Certiphase.' : role ? 'This goes to whoever runs the app, and the answer comes back to your Feedback page.' : 'Write down what is wrong, or could be better, then copy it to send to whoever gave you the app.'}
        </p>
        <Seg<FeedbackKind> value={draft.kind} onChange={(kind) => set({ kind })} options={(Object.keys(KINDS) as FeedbackKind[]).map((value) => ({ value, label: KINDS[value].label }))} />
        <Text label={KINDS[draft.kind].ask} area rows={4} value={draft.words} onChange={(words) => set({ words: words.slice(0, 4000) })} />
        <Select label="Which page it is about" value={places.includes(draft.place) ? draft.place : 'Somewhere else'} onChange={(place) => set({ place })} options={places.map((x) => ({ value: x, label: x }))} />
        {role && (
          <div className="col gap8">
            <div className="label">Pictures of it</div>
            <div className="photo-row">
              {draft.pics.map((p, i) => (
                <div key={i} className="photo-thumb" style={{ cursor: 'default' }}>
                  <img src={p} alt={`Picture ${i + 1}`} />
                  <button className="pic-off" aria-label={`Take picture ${i + 1} off`} onClick={() => set({ pics: draft.pics.filter((_, j) => j !== i) })}>
                    <X size={14} />
                  </button>
                </div>
              ))}
              {draft.pics.length < MOST_PICS && (
                <label className="btn photo-add">
                  <Camera size={16} /> Add a screenshot or photo
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      const files = [...(e.target.files ?? [])]
                      e.target.value = ''
                      void add(files)
                    }}
                  />
                </label>
              )}
            </div>
            {!draft.pics.length && <p className="tiny faint">What you write is kept if you close this, so you can go back to the page, take a screenshot of it, and come back.</p>}
          </div>
        )}
        <details className="small muted">
          <summary>What goes with it</summary>
          <p style={{ marginTop: 6 }}>
            {device}.{trouble && ' And what the app noticed going wrong in the last few minutes:'}
          </p>
          {trouble && <pre className="tiny trouble">{trouble}</pre>}
          <p style={{ marginTop: 6 }}>Nothing from your builds is sent.</p>
        </details>
      </div>
    </Modal>
  )
}
