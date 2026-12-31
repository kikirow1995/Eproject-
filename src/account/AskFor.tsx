// A customer asking their electrician for something. What it is comes first; the rest of what is asked goes by that.
// It comes up over any page, from wherever they thought of it.

import { ArrowLeft, Clapperboard, ClipboardCheck, FileText, HandHelping, Paperclip, Phone, Plus, TriangleAlert, Wrench, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { today, uid } from '../model/ops'
import { useStore } from '../model/store'
import { readSuits, stillToCome, type Suit } from '../model/suits'
import { explainName, putWith, soundsWrong } from '../model/explain'
import type { Explain, ID } from '../model/types'
import { markSent, readWants, type Want, wantTitle, wishName, wishWords } from '../model/wishes'
import { DayPick } from '../ui/DayPick'
import { confirmDialog, Field, fmtDate, Modal, Seg, Select, Text, Toggle } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { db, toPay } from './api'
import { tidy } from './contacts'
import { propose } from './proposing'
import { type AskKind, type Asking, fillAgain, lookForElectricians, lookForRequests, type SentFile, useElectricians } from './requests'
import { WishIcon } from '../features/Wishes'
import { doneAsking, pounds, useAccount } from './state'
import { Steps } from './Steps'
import { FILES } from './sync'
import { asSent, sendPictures, toldIn } from './told'

const MOST = 15 * 1024 * 1024
const fine = (r: { error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message)
}

const KINDS: { id: AskKind; icon: ReactNode; label: string; say: string }[] = [
  { id: 'work', icon: <Plus size={20} />, label: 'New work', say: 'Something fitted, moved or changed, put in words.' },
  { id: 'fault', icon: <TriangleAlert size={20} />, label: 'Something is wrong', say: 'Lights out, a breaker that keeps going off, anything that worries you.' },
  { id: 'test', icon: <ClipboardCheck size={20} />, label: 'A test', say: 'The electrics checked, with a certificate: one is due, you rent it out, or you are selling.' },
  { id: 'add', icon: <Wrench size={20} />, label: 'Work by somebody else', say: 'Something another electrician did, put on your build.' },
]
const ASKS: Record<AskKind, { title: string; what: string; like: string; where: string; more: string }> = {
  work: { title: 'New work', what: 'What would you like done?', like: 'e.g. Two more sockets', where: 'e.g. Kitchen, by the fridge', more: 'Anything else they should know' },
  fault: { title: 'Something is wrong', what: 'What is wrong?', like: 'e.g. No lights upstairs since last night', where: 'e.g. The landing and both bedrooms', more: 'When it started, and what you have tried' },
  test: { title: 'A test', what: 'What is it for?', like: 'e.g. New tenants move in next month', where: '', more: 'How to get in, and anything else they should know' },
  add: { title: 'Work by somebody else', what: 'What was added', like: 'e.g. Car charger on the drive', where: 'e.g. Outside wall of the garage', more: 'Anything else' },
}

/** Shown over whatever is on the screen (see `askFor`). */
export default function AskHost() {
  const asking = useAccount((s) => s.asking)
  return asking ? <AskFor start={asking} /> : null
}

/** The builds of theirs that there is a drawing of, to show something on. */
const useDrawn = () => useStore((s) => s.index).filter((m) => m.sharedBy && !m.only)

function AskFor({ start }: { start: Asking }) {
  const was = start.was
  // pointed at and explained on their build: it can be something they want or something gone wrong, by what they have said of it, and is theirs to change
  const pointed = !was && !start.wants?.length ? start.explain : undefined
  const [kind, setKind] = useState<AskKind | undefined>(was?.kind ?? (pointed && soundsWrong(pointed) ? 'fault' : start.kind))
  const [from, setFrom] = useState(start)
  if (from !== start) {
    setFrom(start)
    // what they have chosen here themselves stays, unless it is said to be something else
    if (!was) setKind(start.kind && start.kind !== from.kind ? start.kind : (kind ?? 'work'))
  }
  const may = useAccount((s) => !!s.me?.may)
  const price = useAccount((s) => s.prices?.request)
  const builds = useStore((s) => s.index.filter((m) => m.sharedBy).length)
  const drawn = useDrawn()
  const [which, setWhich] = useState<'show' | 'explain'>()
  const show = (id: ID, how: 'show' | 'explain') => {
    doneAsking()
    void tryTo(() => propose(id, { explain: how === 'explain' }))
  }
  const onBuild = (how: 'show' | 'explain') => (start.copy ? show(start.copy, how) : drawn.length === 1 ? show(drawn[0].id, how) : setWhich(how))
  useEffect(() => void lookForElectricians(), [])
  // the same form whichever kind it is said to be by then: what they have typed on it, their photos and their days stay
  if (kind) return <TheRest kind={kind} start={start} onBack={was || start.kind ? undefined : () => setKind(undefined)} onKind={pointed && setKind} />
  if (which)
    return (
      <Modal title="On which build?" onClose={doneAsking}>
        <div className="pick-list">
          {drawn.map((m) => (
            <button key={m.id} className="who-row" onClick={() => show(m.id, which)}>
              <span className="grow bold two-lines">{m.name}</span>
            </button>
          ))}
        </div>
      </Modal>
    )
  return (
    <Modal title="What do you need?" onClose={doneAsking}>
      <div className="col gap8" data-tour="ask-kinds">
        {drawn.length > 0 && (
          <>
            <button className="card click row ask-kind" onClick={() => onBuild('show')} data-tour="ask-show">
              <HandHelping size={20} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="bold">Show it on your build</span>
                <span className="small muted">Tap the place in 3D where you would like a socket, a light, or anything else.</span>
              </span>
            </button>
            <button className="card click row ask-kind" onClick={() => onBuild('explain')} data-tour="ask-explain">
              <Clapperboard size={20} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="bold">Explain it step by step</span>
                <span className="small muted">Go from place to place: point at each thing and say what you would like done there.</span>
              </span>
            </button>
          </>
        )}
        {KINDS.filter((k) => k.id !== 'add' || (may && builds)).map((k) => (
          <button key={k.id} className="card click row ask-kind" onClick={() => setKind(k.id)}>
            {k.icon}
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="bold">{k.label}</span>
              <span className="small muted">
                {k.say}
                {k.id === 'add' && price ? ` ${pounds(price)} each time.` : ''}
              </span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  )
}

/** `ELSE`: about nowhere that they have a build of. */
const ELSE = '-'

function TheRest({ kind, start, onBack, onKind }: { kind: AskKind; start: Asking; onBack?: () => void; onKind?: (k: AskKind) => void }) {
  const was = start.was
  const says = ASKS[kind]
  const builds = useStore((s) => s.index)
  const list = useElectricians((s) => s.list)
  const price = useAccount((s) => s.prices?.request)
  const email = useAccount((s) => s.me?.email)
  const phone = useAccount((s) => s.me?.phone)
  const theirs = builds.filter((m) => m.sharedBy)
  const others = kind === 'add'
  const [wants, setWants] = useState<Want[]>(() => start.wants ?? readWants(was?.wants))
  // what is asked for in the picture says what it is and where, so none of it has to be typed
  const shown = wants.length > 0
  const wasTold = useMemo(() => was && toldIn(was), [was])
  const [told, setTold] = useState<Explain | undefined>(start.explain ?? wasTold)
  // the same goes for one that they have explained on their build. A photo by itself does not say what is wanted until it has some words with it
  const said = told?.steps.some((s) => s.words.trim() || s.name) || told?.name ? explainName(told) : ''
  const onBuild = !!told?.steps.some((s) => s.view !== 'photo')
  // asked of one electrician, it is about a build of theirs if there is one. Work to be put on a build is always about one
  const [copy, setCopy] = useState<ID>(() => {
    if (was) return was.copy_id ?? ELSE
    const by = start.firm && tidy(list?.find((x) => x.id === start.firm)?.name ?? '')
    const one = by ? theirs.find((m) => tidy(m.sharedBy!) === by) : start.firm ? undefined : theirs[0]
    return start.copy ?? (one ?? (others ? theirs[0] : undefined))?.id ?? ELSE
  })
  const [firm, setFirm] = useState<ID | undefined>(was?.firm_id ?? start.firm)
  const auto = wantTitle(readWants(was?.wants)) || (wasTold ? explainName(wasTold) : '')
  const [typed, setTitle] = useState(was && was.title !== auto ? was.title : (start.title ?? ''))
  const title = typed || wantTitle(wants) || said
  const [place, setPlace] = useState(was?.place ?? start.place ?? '')
  const [by, setBy] = useState(was?.done_by ?? '')
  const [on, setOn] = useState(was?.done_on ?? '')
  const [details, setDetails] = useState(was?.details ?? start.details ?? '')
  // asked for again while it is up, as the assistant does with other words. One that has been sent before keeps what is not spoken of
  const [from, setFrom] = useState(start)
  if (from !== start) {
    setFrom(start)
    setTitle(fillAgain(typed, from.title ?? was?.title, start.title ?? was?.title, '. '))
    setPlace(fillAgain(place, from.place ?? was?.place, start.place ?? was?.place, ', '))
    setDetails(fillAgain(details, from.details, start.details))
  }
  const [had, setHad] = useState<SentFile[]>(was?.files ?? [])
  const [files, setFiles] = useState<File[]>([])
  const [days, setDays] = useState<Suit[]>(() => stillToCome(readSuits(was?.days), today()))
  const [first, setFirst] = useState(!!was?.priority)
  const [ring, setRing] = useState(phone ?? '')
  const [busy, setBusy] = useState(false)
  // kept if it does not go through, so that it is not made twice
  const id = useRef(was?.id)
  const box = useRef<HTMLInputElement>(null)
  const build = theirs.find((m) => m.id === copy)
  // new work goes to whoever the app belongs to, unless they would sooner it went to whoever made the build. Anything wrong with it, or a test of it, is for whoever made it first
  const maker = build && list?.find((x) => tidy(x.name) === tidy(build.sharedBy!))
  const boss = list?.find((x) => x.creator)
  const both = !!build && !others && !!boss && boss.id !== maker?.id
  const whose = list?.find((x) => x.id === (firm ?? (build ? (both && kind === 'work' ? boss : maker)?.id : list[0]?.id)))
  const who = whose?.name ?? build?.sharedBy ?? 'your electrician'
  const tel = whose?.phone || build?.sharedReach?.phone
  const none = !had.length && !files.length
  /** It has gone: this only puts it right. */
  const gone = !!was && was.status !== 'draft'
  const fee = others ? (was?.fee_pence ?? price) : 0
  const ready = !!title.trim() && (others ? !!build || !!was : !!build || !!whose || !!was)
  const send = async () => {
    if (others && none && !gone && !(await confirmDialog('Send it with no certificate?', 'It cannot go on your build until an electrician has been to check it, which you pay them for. If you can get the certificate from whoever did the work, add it first.', 'Send it anyway', false))) return
    setBusy(true)
    const ok = await tryTo(async () => {
      const row = { title: title.trim(), details: details.trim(), place: place.trim(), done_by: others ? by.trim() : '', done_on: (others && on) || null, ...(shown || readWants(was?.wants).length ? { wants } : {}), ...(told || wasTold ? { explain: told ? asSent(told) : null } : {}), ...(days.length || was?.days ? { days } : {}), ...(first || was?.priority ? { priority: first } : {}) }
      if (id.current) {
        // the pictures first, so that nobody is ever shown a step without its own
        if (told) await sendPictures(id.current, told, wasTold)
        fine(await db.from('requests').update(row).eq('id', id.current))
      } else {
        const made = await db.from('requests').insert({ ...row, kind, ...(build ? { copy_id: build.id } : {}), ...(build && !(both && whose === boss) ? {} : { firm_id: whose?.id }) }).select('id').single()
        fine(made)
        id.current = (made.data as { id: ID }).id
        if (told) await sendPictures(id.current, told)
      }
      const all = [...had]
      for (const f of files) {
        const path = `requests/${id.current}/${uid()}.${f.type === 'application/pdf' ? 'pdf' : (f.type.split('/')[1] ?? 'jpg')}`
        const { error } = await db.storage.from(FILES).upload(path, f, { contentType: f.type })
        if (error) throw new Error(`${f.name} could not be sent: ${error.message}`)
        all.push({ path, name: f.name.slice(0, 120), size: f.size })
      }
      setHad(all)
      setFiles([])
      if (words(all) !== words(was?.files ?? [])) fine(await db.from('requests').update({ files: all }).eq('id', id.current))
      // the number they gave is kept for the next time too
      if (ring.trim() && ring.trim() !== phone) {
        const { error } = await db.from('profiles').update({ phone: ring.trim() }).eq('id', useAccount.getState().me!.id)
        if (!error) useAccount.setState((s) => ({ me: s.me && { ...s.me, phone: ring.trim() } }))
      }
      if (gone) useStore.getState().toast(`Changed. ${upper(who)} will see it as it is now.`)
      else if (others) await toPay({ do: 'request', id: id.current })
      else {
        fine(await db.rpc('send_request', { request: id.current }))
        useStore.getState().toast(`Sent. ${upper(who)} will see it when they next open the app${days.length ? ', and will say yes to one of your days or offer you others' : ''}.${kind === 'fault' ? ' Ring them as well if it cannot wait.' : ''}`, 8000)
      }
    })
    setBusy(false)
    await lookForRequests()
    if (!ok) return
    // what they showed stays on the build, as something that has been sent
    const { project, settle, setUi } = useStore.getState()
    if (id.current && project && project.id === (was?.copy_id ?? build?.id)) {
      settle((d) => {
        markSent(d, id.current!, wants.map((w) => w.id))
        if (told) putWith(d, id.current!, asSent(told))
      })
      // it has gone as it is: there is no going back a step on this side only
      useStore.setState({ past: [], future: [], undone: [], coalesceKey: undefined })
      setUi({ wishFor: undefined })
    }
    doneAsking()
  }
  const add = (picked: FileList | File[] | null) => {
    const { toast } = useStore.getState()
    const next = [...(picked ?? [])].filter((f) => {
      if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(f.type)) return void toast(`${f.name} is not a PDF or a photo.`)
      if (f.size > MOST) return void toast(`${f.name} is too big: 15 MB is the most.`)
      return true
    })
    setFiles((x) => [...x, ...next].slice(0, 10 - had.length))
  }
  const lines = (
    <>
      {had.map((f) => (
        <Line key={f.path} name={f.name} off={() => setHad((x) => x.filter((y) => y !== f))} />
      ))}
      {files.map((f, i) => (
        <Line key={i} name={f.name} off={() => setFiles((x) => x.filter((y) => y !== f))} />
      ))}
    </>
  )
  const there = was ? was.copy_id : build?.id
  /** The pictures come straight after what is wanted. Somebody asking for a test has nothing to show, so there they are last. */
  const early = !others && (shown || onBuild || kind !== 'test')
  const steps = (
    <div className="col gap8">
      <Steps e={told} set={setTold} onPdf={add} wrong={kind === 'fault'} more={there && builds.some((m) => m.id === there && !m.only) ? () => (doneAsking(), void tryTo(() => propose(there, { ...(was ? { was, change: true } : {}), explain: true }))) : undefined} />
      {lines}
    </div>
  )
  return (
    <Modal
      title={
        onBack ? (
          <span className="row" style={{ gap: 6 }}>
            <button className="icon-btn sm" onClick={onBack} aria-label="Something else" title="Something else">
              <ArrowLeft size={17} />
            </button>
            {says.title}
          </span>
        ) : gone ? (
          'Change what you asked'
        ) : onKind ? (
          `Send it to ${who}`
        ) : (
          says.title
        )
      }
      onClose={doneAsking}
      draft
      footer={
        <button className="btn primary" disabled={busy || !ready} onClick={() => void send()} data-tour="ask-send">
          {busy ? 'One moment…' : gone ? 'Save' : fee ? `Pay ${pounds(fee)} and send` : 'Send it'}
        </button>
      }
    >
      <div className="col gap12">
        {onKind && <Seg value={kind} onChange={onKind} options={(['work', 'fault'] as const).map((k) => ({ value: k, label: ASKS[k].title }))} />}
        {kind === 'fault' && !gone && (
          <div className="issue warn">
            <div>
              If anything is hot, sparking or smells of burning, switch it off at the main switch first, then ring them.
              {tel && (
                <div style={{ marginTop: 8 }}>
                  <a className="btn sm" href={`tel:${tel.replace(/[^\d+]/g, '')}`}>
                    <Phone size={15} /> Ring {who}
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
        {!was && !shown && !onBuild && (theirs.length > 1 || (theirs.length === 1 && !others)) && (
          <Select
            label="Which building"
            value={copy}
            onChange={setCopy}
            options={[...theirs.map((m) => ({ value: m.id, label: m.name })), ...(others || !list?.length ? [] : [{ value: ELSE, label: 'Somewhere else' }])]}
          />
        )}
        {!was && both && (
          <Select
            label="Who to send it to"
            value={whose?.id ?? ''}
            onChange={(x) => setFirm(x)}
            options={[boss, maker].flatMap((x) => (x ? [{ value: x.id ?? '', label: x === maker ? `${x.name}, who made this build` : x.name }] : []))}
          />
        )}
        {!was && !build && !others && (list?.length ?? 0) > 1 && <Select label="Who to ask" value={whose?.id ?? ''} onChange={(x) => setFirm(x)} options={list!.map((x) => ({ value: x.id ?? '', label: x.name }))} />}
        {!was && !build && !list && <p className="small muted">Looking for your electrician…</p>}
        {!was && !build && list && !list.length && <div className="issue warn">Nobody has sent you anything yet, so there is nobody to ask. Give your electrician your address, {email}, and ask them to share your build with you.</div>}
        {shown ? (
          <Shown wants={wants} off={(gone_) => setWants((x) => x.filter((w) => w.id !== gone_))} more={build || was?.copy_id ? () => (doneAsking(), void tryTo(() => propose((was?.copy_id ?? build?.id)!, was ? { was, change: true } : {}))) : undefined} />
        ) : onBuild ? null : (
          <Text label={says.what} placeholder={said || says.like} value={typed} onChange={setTitle} />
        )}
        {early && steps}
        {shown || onBuild ? null : !build && !others && (!was || !was.copy_id) ? (
          <Text label="The address" placeholder="e.g. 3 Market Row, Westbury, BA13 3BN" value={place} onChange={setPlace} />
        ) : (
          (says.where || place) && <Text label="Where" placeholder={says.where} value={place} onChange={setPlace} />
        )}
        {others && (
          <div className="grid c2">
            <Text label="Who did the work" value={by} onChange={setBy} />
            <Field label="When">
              <input type="date" value={on} max={today()} onChange={(e) => setOn(e.target.value)} />
            </Field>
          </div>
        )}
        <Text label={says.more} area rows={3} value={details} onChange={setDetails} />
        {!others && (
          <div className="col gap8" data-tour="ask-days">
            <DayPick label="When would suit you? Tap one day or several, the best one first" ranked value={days} onChange={setDays} />
            <Toggle label="This is a priority. Please put me first if you can" checked={first} onChange={setFirst} />
          </div>
        )}
        {others ? (
          <div className="col gap8">
            <div className="label">Certificate for the work</div>
            {lines}
            <input
              ref={box}
              type="file"
              multiple
              accept="application/pdf,image/jpeg,image/png,image/webp"
              className="hide"
              aria-label="Certificate for the work"
              onChange={(e) => {
                add(e.target.files)
                e.target.value = ''
              }}
            />
            <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => box.current?.click()}>
              <Paperclip size={16} /> Add a PDF or a photo of it
            </button>
          </div>
        ) : (
          !early && steps
        )}
        {!others && <Text label="Your phone number" type="tel" value={ring} onChange={setRing} />}
        {fee && !gone ? <p className="tiny faint">The {pounds(fee)} is for looking at your request, whether or not it can be accepted.</p> : null}
        {gone && was.answered_at === null && <p className="tiny faint">Sent {fmtDate(was.paid_at ?? was.created_at)}.</p>}
      </div>
    </Modal>
  )
}

/** What they have shown on their build, a line each. */
function Shown({ wants, off, more }: { wants: Want[]; off: (id: ID) => void; more?: () => void }) {
  return (
    <div className="col gap8" data-tour="ask-shown">
      <div className="label">What you would like</div>
      {wants.map((w) => (
        <div key={w.id} className="who-line">
          <WishIcon kind={w.kind} />
          <span className="grow" style={{ minWidth: 0 }}>
            <span className="small bold two-lines">{wishName(w)}</span>
            <span className="tiny muted two-lines">{[w.where, wishWords(w)].filter(Boolean).join(': ')}</span>
          </span>
          <button className="icon-btn sm" aria-label={`Take off ${wishName(w)}`} onClick={() => off(w.id)}>
            <X size={15} />
          </button>
        </div>
      ))}
      {more && (
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={more}>
          <HandHelping size={16} /> Add or move something in 3D
        </button>
      )}
    </div>
  )
}

const upper = (x: string) => x.replace(/^./, (c) => c.toUpperCase())
const words = (x: SentFile[]) => x.map((f) => f.path).join()

const Line = ({ name, off }: { name: string; off: () => void }) => (
  <div className="who-line">
    <FileText size={16} color="var(--muted)" />
    <span className="grow two-lines small">{name}</span>
    <button className="icon-btn sm" aria-label={`Take off ${name}`} onClick={off}>
      <X size={15} />
    </button>
  </div>
)
