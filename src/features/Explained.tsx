// A job on a build, by itself: every scene of it with what needs doing, who is to do it and by when, and the folder that it is
// in. It is given a name here, shared, sent, printed and ticked off; and from any scene of it, it is one press to the place itself on the
// drawing. Where nothing is drawn its scenes are photos, and they are gone through here.

import { ArrowDown, ArrowUp, Check, Ellipsis, Eye, FileText, Folder, MapPin, Pencil, Play, Plus, Send, Share2, Trash2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useRole } from '../account/state'
import { useTheirs } from '../account/theirs'
import { editExplain, editStep, explainName, foldersOf, isDone, isOnIt, putOnIt, removeExplain, removeStep, sayIt, shiftStep, stepName, stepsOf } from '../model/explain'
import { jobCalled, whereIs } from '../model/shown'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Explain, ExplainStep, ID } from '../model/types'
import { Field, Modal, Toggle, confirmDialog, fmtDate } from '../ui/kit'
import { canChange, change, finishJob, goThrough, hasPlace, newJob, onDrawing, sendExplain, shootFile, tick } from './explaining'
import { Frames, PhotoStep } from './Frames'
import { StepPicture } from './Marks'
import { DuePicks } from './NoteBits'
import { SharedWith } from './SharedWith'
import { shareIt } from './shareNote'
import { EditStep } from './StepSheet'
import './explain.css'

const InCertiphase = __ACCOUNTS__ ? lazy(() => import('../account/InCertiphase')) : undefined

export default function Explained() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const e = p.explains?.find((x) => x.id === ui.explainId)
  useEffect(() => {
    // taken back with Undo, or gone from the copy
    if (!e) setUi({ explainId: undefined })
  }, [e, setUi])
  return e?.steps.length ? <Job key={e.id} e={e} /> : null
}

function Job({ e }: { e: Explain }) {
  const p = useProject()
  const ui = useUi()
  const ro = useStore(readOnly)
  const role = useRole()
  const { setUi, toastUndo } = useStore.getState()
  /** The pictures themselves, one at a time and as large as they go: where nothing is drawn, or the scene is a photo. */
  const [look, setLook] = useState<number>()
  const [more, setMore] = useState<ID>()
  const [editing, setEditing] = useState<ID>()
  const list = useRef<HTMLDivElement>(null)
  const n = e.steps.length
  const mine = canChange(p, ro, e)
  const at = Math.max(0, Math.min(n - 1, ui.explainAt ?? 0))
  // from a scene of it on the drawing: that is the one in sight here
  useEffect(() => {
    if (at) list.current?.children[at]?.scrollIntoView({ block: 'center' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const close = () => setUi({ explainId: undefined, explainAt: undefined })
  /** To the place itself, or to the picture of it where there is no such place on this build. */
  const go = (i: number, edit = false) => {
    setMore(undefined)
    const s = e.steps[i]
    if (!onDrawing(p, s)) return edit ? setEditing(s.id) : setLook(i)
    goThrough(e.id, i, edit)
  }
  const drop = async () => {
    if ((n > 1 || e.steps[0].words.trim()) && !(await confirmDialog('Delete this job?', `“${explainName(e)}” and its ${stepsOf(e)} go from ${jobCalled(p)}. The building and everything on it stay as they are.`, 'Delete the job', true))) return
    change((d) => removeExplain(d, e.id))
    toastUndo('Job deleted')
  }
  const put = (fn: (x: Explain) => void, key?: string) => change((d) => editExplain(d, e.id, fn), key)
  const addPhoto = (f: File | undefined) => {
    setUi({ explaining: { id: e.id } })
    void shootFile(f)
  }
  const first = Math.max(0, e.steps.findIndex((s) => !s.done))
  // sending it is what a customer has made it for
  const send = mine && role === 'customer'
  const edited = e.steps.find((s) => s.id === editing)
  return (
    <Modal
      wide
      className="job-on"
      title={
        <span className="job-on-title">
          <span className="two-lines">{explainName(e)}</span>
          <span className="tiny muted two-lines">{[jobCalled(p), whereIs(p)].filter(Boolean).join(' · ')}</span>
        </span>
      }
      onClose={close}
      footer={
        <>
          {mine && (
            <button className="btn ghost danger" onClick={() => void drop()} aria-label="Delete this job" title="Delete this job">
              <Trash2 size={16} />
            </button>
          )}
          <span className="grow" />
          <button className="btn" onClick={() => void import('../print/explainPdf').then((m) => m.showExplainPdf(e.id))} title="A PDF of it, to print or to send">
            <FileText size={16} /> PDF
          </button>
          {!ro && (
            <button className="btn" onClick={() => shareIt({ kind: 'steps', id: e.id })} data-tour="explain-share">
              <Share2 size={16} /> Share
            </button>
          )}
          <button className={`btn ${send ? '' : 'primary'}`} onClick={() => go(first)} data-tour="explain-go">
            <Play size={16} /> Go through it
          </button>
          {send && (
            <button className="btn primary" onClick={() => void sendExplain(e.id)} data-tour="explain-send">
              <Send size={16} /> Send
            </button>
          )}
        </>
      }
    >
      <div className="job-on-cols">
        <section className="col gap8">
          {mine && <Name e={e} />}
          {ro ? !!e.say?.trim() && <p className="small job-also">{e.say.trim()}</p> : <Also e={e} />}
          <div className="job-scenes" ref={list} data-tour="explain-scenes">
            {e.steps.map((s, i) => (
              <div key={s.id} className={`job-scene ${s.done ? 'done' : ''} ${i === at && at > 0 ? 'on' : ''}`}>
                <button className="job-scene-main" onClick={() => go(i)} title="Show me this on the drawing">
                  <StepPicture s={s} small />
                  <span className="job-scene-say">
                    <span className="job-scene-of">
                      <b className="job-scene-n">{i + 1}</b>
                      <b className="two-lines">{stepName(s)}</b>
                    </span>
                    <span className={`job-scene-words ${s.words.trim() ? '' : 'faint'}`}>{s.words.trim() || 'Nothing written for this one yet.'}</span>
                    {!!s.photos?.length && (
                      <span className="job-scene-photos">
                        {s.photos.slice(0, 6).map((x) => (
                          <StepPicture key={x.id} s={{ pic: x.id, w: x.w, h: x.h, marks: x.marks ?? [] }} small />
                        ))}
                        {s.photos.length > 6 && <span className="tiny muted">and {s.photos.length - 6} more</span>}
                      </span>
                    )}
                  </span>
                </button>
                <span className="job-scene-acts">
                  {!ro && (
                    <button className={`scene-tick ${s.done ? 'on' : ''}`} role="checkbox" aria-checked={!!s.done} onClick={() => tick(e.id, s.id)} aria-label={`Scene ${i + 1} is done`} title={s.done ? `Done ${fmtDate(s.done)}` : 'Done'} data-tour={i ? undefined : 'explain-tick'}>
                      <Check size={16} />
                    </button>
                  )}
                  {mine && (
                    <button className={`icon-btn sm ${more === s.id ? 'on' : ''}`} aria-expanded={more === s.id} aria-label={`Change scene ${i + 1}`} title="Change it, move it, delete it" onClick={() => setMore(more === s.id ? undefined : s.id)}>
                      <Ellipsis size={17} />
                    </button>
                  )}
                </span>
                {more === s.id && (
                  <div className="row wrap step-more">
                    <button className="btn sm" onClick={() => go(i, true)}>
                      <Pencil size={15} /> Change it
                    </button>
                    {!p.only && (
                      <button className="btn sm" onClick={() => void newJob({ id: e.id, at: i + 1 })}>
                        <Plus size={15} /> A scene after this
                      </button>
                    )}
                    <button className="btn sm" disabled={!i} onClick={() => change((d) => shiftStep(d, e.id, s.id, -1))}>
                      <ArrowUp size={15} /> Earlier
                    </button>
                    <button className="btn sm" disabled={i === n - 1} onClick={() => change((d) => shiftStep(d, e.id, s.id, 1))}>
                      <ArrowDown size={15} /> Later
                    </button>
                    {n > 1 && (
                      <button
                        className="btn sm danger"
                        onClick={() => {
                          setMore(undefined)
                          change((d) => removeStep(d, e.id, s.id))
                          toastUndo(`Scene ${i + 1} deleted`)
                        }}
                      >
                        <Trash2 size={15} /> Delete it
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          {mine && (
            <div className="row">
              {p.only ? (
                <PhotoStep label="Another photo" className="btn" onFiles={([f]) => addPhoto(f)} />
              ) : (
                <button className="btn" onClick={() => void newJob({ id: e.id })} data-tour="explain-add">
                  <Plus size={16} /> New scene
                </button>
              )}
            </div>
          )}
        </section>
        {!ro && (
          <section className="col gap12 job-about" data-tour="explain-about">
            <div className="col gap8">
              <Typed label="Who is to do it" value={e.who} names={peopleOn(p.explains)} placeholder="A name, or leave it open" onKeep={(x) => put((d) => void (x ? (d.who = x) : delete d.who))} />
              <Crew who={e.who} onPick={(x) => put((d) => void (x ? (d.who = x) : delete d.who))} />
            </div>
            <div className="col gap8">
              <Field label="Wanted by">
                <input type="date" value={e.due ?? ''} onChange={(x) => put((d) => void (x.target.value ? (d.due = x.target.value) : delete d.due))} />
              </Field>
              <DuePicks value={e.due} onChange={(x) => put((d) => void (x ? (d.due = x) : delete d.due))} />
            </div>
            <Toggle label="Urgent" checked={!!e.urgent} onChange={(x) => put((d) => void (x ? (d.urgent = true) : delete d.urgent))} />
            <div className="col gap8">
              <Typed label="Folder" value={e.folder} names={foldersOf(p)} placeholder="None" onKeep={(x) => put((d) => void (x ? (d.folder = x) : delete d.folder))} />
              {foldersOf(p).length > 0 && (
                <div className="due-picks" role="group" aria-label="Put it in one of these">
                  {foldersOf(p).map((f) => (
                    <button key={f} type="button" className={`find-chip ${e.folder?.trim() === f ? 'on' : ''}`} aria-pressed={e.folder?.trim() === f} onClick={() => put((d) => void (d.folder?.trim() === f ? delete d.folder : (d.folder = f)))}>
                      <Folder size={13} /> {f}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Toggle
              label={
                <>
                  <Eye size={15} style={{ verticalAlign: -3 }} /> The client sees it on their copy
                </>
              }
              checked={!!e.client}
              onChange={(on) => put((x) => void (on ? (x.client = true) : delete x.client))}
            />
            <Toggle label={e.closed ? `All of it is done, ${fmtDate(e.closed)}` : 'All of it is done'} checked={isDone(e)} onChange={(on) => finishJob(e.id, on)} />
            {InCertiphase && (
              <Suspense fallback={null}>
                <InCertiphase e={e} />
              </Suspense>
            )}
          </section>
        )}
      </div>
      <div className="row wrap tiny faint job-on-by">
        <span>{[e.by && `By ${e.by}`, fmtDate(e.updated ?? e.created), e.ask && !ro && 'came with their request', e.sent && ro && 'sent'].filter(Boolean).join(' · ')}</span>
        {!ro && <SharedWith id={e.id} />}
      </div>
      {look !== undefined && <Frames name={explainName(e)} steps={e.steps} i={Math.min(look, n - 1)} go={setLook} still={!!edited} onClose={() => setLook(undefined)} acts={<Onward p={p.only ? undefined : e.steps[Math.min(look, n - 1)]} go={() => go(look)} can={!p.only && hasPlace(p, e.steps[Math.min(look, n - 1)])} />} />}
      {edited && (
        <EditStep
          key={edited.id}
          s={edited}
          title={`Scene ${e.steps.indexOf(edited) + 1}`}
          onClose={() => setEditing(undefined)}
          onSave={(x) => {
            setEditing(undefined)
            change((d) => editStep(d, e.id, edited.id, (y) => sayIt(y, x)))
          }}
        />
      )}
    </Modal>
  )
}

/** From a photo that is up large, to the place it is of. */
const Onward = ({ p, go, can }: { p?: ExplainStep; go: () => void; can: boolean }) =>
  p && can ? (
    <div className="row">
      <button className="btn" onClick={go}>
        <MapPin size={16} /> Show me on the drawing
      </button>
    </div>
  ) : null

/** Whoever works for the company: in Certiphase, for those who have it, where each of them is then told of it. For anybody else, by the company's own details. */
const crewOf = (team: readonly string[]): readonly string[] => (team.length ? team : [...new Set(useStore.getState().settings.engineers.map((x) => x.name.trim()).filter(Boolean))])
/** Everybody that there is a job for on this build already, and whoever works here. */
const peopleOn = (all: readonly Explain[] | undefined): string[] => [...new Set([...crewOf(useTheirs.getState().team), ...(all ?? []).map((x) => x.who?.trim() ?? '')].filter(Boolean))]

/** More of them than this would be a list to look through, and the box for it finds them as they are typed. */
const CREW = 12
/** Each of them to put on it, or take off it, with one press. */
function Crew({ who, onPick }: { who: string | undefined; onPick: (who: string | undefined) => void }) {
  const team = useTheirs((s) => s.team)
  const all = crewOf(team)
  if (!all.length || all.length > CREW) return null
  return (
    <div className="due-picks" role="group" aria-label="Give it to one of these">
      {all.map((name) => {
        const on = isOnIt(who, name, all)
        return (
          <button key={name} type="button" className={`find-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onPick(putOnIt(who, name, all))}>
            {name}
          </button>
        )
      })}
    </div>
  )
}

const leave = (x: KeyboardEvent<HTMLInputElement>) => x.key === 'Enter' && x.currentTarget.blur()

/** A box that is kept once it is left, and not letter by letter: half a name is not a folder. */
function Typed({ label, value, names, placeholder, onKeep }: { label: string; value: string | undefined; names: readonly string[]; placeholder: string; onKeep: (x: string) => void }) {
  const [text, setText] = useState(value ?? '')
  const [was, setWas] = useState(value)
  if (was !== value) {
    setWas(value)
    setText(value ?? '')
  }
  const id = `job-${label.toLowerCase().replace(/\W+/g, '-')}`
  const keep = () => text.trim() !== (value ?? '') && onKeep(text.trim())
  return (
    <Field label={label}>
      <input list={names.length ? id : undefined} value={text} maxLength={120} placeholder={placeholder} onChange={(x) => setText(x.target.value)} onBlur={keep} onKeyDown={leave} />
      {names.length > 0 && (
        <datalist id={id}>
          {names.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      )}
    </Field>
  )
}

/** What else there is to know before going, kept once it is left. */
function Also({ e }: { e: Explain }) {
  const [text, setText] = useState(e.say ?? '')
  const [was, setWas] = useState(e.say)
  if (was !== e.say) {
    setWas(e.say)
    setText(e.say ?? '')
  }
  const keep = () => text.trim() !== (e.say ?? '') && change((d) => editExplain(d, e.id, (x) => void (text.trim() ? (x.say = text.trim()) : delete x.say)))
  return (
    <label className="field">
      <span>Anything else to know</span>
      <textarea className="input" rows={text.length > 90 || text.includes('\n') ? 4 : 2} value={text} maxLength={4000} placeholder="How to get in, what to bring" onChange={(x) => setText(x.target.value)} onBlur={keep} data-tour="explain-say" />
    </label>
  )
}

/** What the job is called: until it is given a name, how its first scene begins. */
function Name({ e }: { e: Explain }) {
  const [name, setName] = useState(e.name)
  const [was, setWas] = useState(e.name)
  if (was !== e.name) {
    setWas(e.name)
    setName(e.name)
  }
  const keep = () => name.trim() !== e.name && change((d) => editExplain(d, e.id, (x) => void (x.name = name.trim())))
  return (
    <label className="field">
      <span>Call it</span>
      <input className="input" value={name} maxLength={180} placeholder={explainName({ name: '', steps: e.steps })} onChange={(x) => setName(x.target.value)} onBlur={keep} onKeyDown={leave} data-tour="explain-name" />
    </label>
  )
}
