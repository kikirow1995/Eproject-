// A job explained step by step, to be gone through, put right, shared, sent and worked from. From any step it is one press to the
// place itself, on the plan, in 3D or on foot, just as it was looked at.

import { ChevronsLeft, ChevronsRight, Ellipsis, Eye, FileText, Footprints, Pencil, Plus, Send, Share2, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRole } from '../account/state'
import { editExplain, editStep, explainName, removeExplain, removeStep, sayIt, shiftStep, stepsOf } from '../model/explain'
import { today } from '../model/ops'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Explain } from '../model/types'
import { Toggle, confirmDialog, fmtDate } from '../ui/kit'
import { canChange, change, goThrough, hasPlace, sendExplain, shootFile, startExplaining } from './explaining'
import { Frames, PhotoStep } from './Frames'
import { SharedWith } from './SharedWith'
import { shareIt } from './shareNote'
import { EditStep } from './StepSheet'

export default function Explained() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const e = p.explains?.find((x) => x.id === ui.explainId)
  useEffect(() => {
    // taken back with Undo, or gone from the copy
    if (!e) setUi({ explainId: undefined })
  }, [e, setUi])
  return e?.steps.length ? <Player key={e.id} e={e} /> : null
}

function Player({ e }: { e: Explain }) {
  const p = useProject()
  const ui = useUi()
  const ro = useStore(readOnly)
  const role = useRole()
  const { setUi, toastUndo } = useStore.getState()
  const [editing, setEditing] = useState(false)
  const [more, setMore] = useState(false)
  const n = e.steps.length
  const i = Math.max(0, Math.min(n - 1, ui.explainAt ?? 0))
  const s = e.steps[i]
  const mine = canChange(p, ro, e)
  const go = (to: number) => {
    setMore(false)
    setUi({ explainAt: Math.max(0, Math.min(n - 1, to)) })
  }
  /** One more, at that place among them. Where nothing is drawn it is a photo. */
  const addAt = (at: number, file?: File) => {
    setMore(false)
    const where = { id: e.id, ...(at < n ? { at } : {}) }
    if (file) {
      setUi({ explaining: where })
      return void shootFile(file)
    }
    // from where this one was looked at: the next thing is as likely as not beside it
    if (hasPlace(p, s)) goThrough(e.id, i)
    startExplaining(where)
  }
  const drop = async () => {
    if (n > 1 && !(await confirmDialog('Delete all of it?', `“${explainName(e)}” and its ${stepsOf(e)} go from this job.`, 'Delete', true))) return
    change((d) => removeExplain(d, e.id))
    toastUndo('Deleted')
  }
  // sending it is what a customer has explained it for: at the end that is the button, where it cannot be missed
  const send = mine && role === 'customer' && (
    <button className="btn primary" onClick={() => void sendExplain()} data-tour="explain-send">
      <Send size={16} /> Send to your electrician
    </button>
  )
  return (
    <>
      <Frames
        name={e.name}
        steps={e.steps}
        i={i}
        go={go}
        still={editing}
        onClose={() => setUi({ explainId: undefined, explainAt: undefined })}
        end={send}
        acts={
          <>
            {!ro && <Toggle label={s.done ? `Done ${fmtDate(s.done)}` : 'Done'} checked={!!s.done} onChange={(on) => change((d) => editStep(d, e.id, s.id, ({ done: _, ...x }) => (on ? { ...x, done: today() } : x)))} />}
            <div className="row wrap" style={{ gap: 8 }}>
              {!p.only && hasPlace(p, s) && (
                <button className="btn" onClick={() => goThrough(e.id, i)} data-tour="explain-go">
                  <Footprints size={16} /> Take me there
                </button>
              )}
              {mine && (
                <button className="btn" onClick={() => setEditing(true)}>
                  <Pencil size={15} /> Change
                </button>
              )}
              {mine && (
                <button className={`btn ${more ? 'on' : ''}`} aria-expanded={more} onClick={() => setMore(!more)}>
                  <Ellipsis size={16} /> More
                </button>
              )}
            </div>
            {more && mine && (
              <div className="row wrap step-more">
                {p.only ? (
                  <PhotoStep label="A photo after this" onFiles={([f]) => addAt(i + 1, f)} />
                ) : (
                  <button className="btn sm" onClick={() => addAt(i + 1)}>
                    <Plus size={15} /> A step after this
                  </button>
                )}
                <button className="btn sm" disabled={!i} onClick={() => (change((d) => shiftStep(d, e.id, s.id, -1)), setUi({ explainAt: i - 1 }))}>
                  <ChevronsLeft size={15} /> Earlier
                </button>
                <button className="btn sm" disabled={i === n - 1} onClick={() => (change((d) => shiftStep(d, e.id, s.id, 1)), setUi({ explainAt: i + 1 }))}>
                  <ChevronsRight size={15} /> Later
                </button>
                <button
                  className="btn sm danger"
                  onClick={() => {
                    setMore(false)
                    change((d) => removeStep(d, e.id, s.id))
                    toastUndo(`Step ${i + 1} deleted`)
                  }}
                >
                  <Trash2 size={15} /> Delete this step
                </button>
              </div>
            )}
          </>
        }
        add={
          mine &&
          (p.only ? (
            <PhotoStep className="film-add" onFiles={([f]) => addAt(n, f)} />
          ) : (
            <button className="film-add" onClick={() => addAt(n)} title="Add a step" aria-label="Add a step" data-tour="explain-add">
              <Plus size={20} />
            </button>
          ))
        }
      >
        <div className="explain-all">
          {mine && <Name e={e} />}
          <div className="row wrap" style={{ gap: 8 }}>
            {i < n - 1 && send}
            {!ro && (
              <button className="btn" onClick={() => shareIt({ kind: 'steps', id: e.id })} data-tour="explain-share">
                <Share2 size={16} /> Share
              </button>
            )}
            <button className="btn" onClick={() => void import('../print/explainPdf').then((m) => m.showExplainPdf(e.id))}>
              <FileText size={16} /> PDF
            </button>
            {mine && (
              <button className="btn danger" onClick={() => void drop()}>
                <Trash2 size={15} /> Delete all
              </button>
            )}
          </div>
          {!ro && (
            <Toggle
              label={
                <>
                  <Eye size={15} style={{ verticalAlign: -3 }} /> Goes in the client’s copy of this job
                </>
              }
              checked={!!e.client}
              onChange={(on) => change((d) => editExplain(d, e.id, (x) => (on ? (x.client = true) : delete x.client)))}
            />
          )}
          <div className="row wrap tiny faint">
            <span>{[e.by, fmtDate(e.updated ?? e.created), e.ask && !ro && 'came with their request', e.sent && ro && 'sent'].filter(Boolean).join(' · ')}</span>
            {!ro && <SharedWith id={e.id} />}
          </div>
        </div>
      </Frames>
      {editing && (
        <EditStep
          key={s.id}
          s={s}
          title={`Step ${i + 1}`}
          onClose={() => setEditing(false)}
          onSave={(x) => {
            setEditing(false)
            change((d) => editStep(d, e.id, s.id, (y) => sayIt(y, x)))
          }}
        />
      )}
    </>
  )
}

/** What the whole of it is called: until it is given a name, how its first step begins. */
function Name({ e }: { e: Explain }) {
  const [name, setName] = useState(e.name)
  const keep = () => name.trim() !== e.name && change((d) => editExplain(d, e.id, (x) => void (x.name = name.trim())))
  return (
    <label className="field">
      <span>Call it</span>
      <input className="input" value={name} maxLength={180} placeholder={explainName({ name: '', steps: e.steps })} onChange={(x) => setName(x.target.value)} onBlur={keep} onKeyDown={(x) => x.key === 'Enter' && x.currentTarget.blur()} />
    </label>
  )
}
