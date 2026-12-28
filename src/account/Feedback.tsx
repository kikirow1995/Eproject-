// What has been said about the app. For the creator, everything anybody has sent, to answer and to say where it
// has got to. For everybody else, what they have sent themselves and what has come back.

import { Check, Copy, MessageSquareWarning, Pencil, Plus, Reply, Search, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { appOf, APPS, type AppName, inWords, KINDS, pageOf, tellUs, type FeedbackKind } from '../features/feedback'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { Some } from '../ui/Arrange'
import { copyWords } from '../ui/copy'
import { confirmDialog, Empty, fmtDate, Modal, Seg, Text } from '../ui/kit'
import { useNear } from '../ui/near'
import { tryTo } from './Account'
import './account.css'
import '../features/work.css'
import { db } from './api'
import { changeFeedback, deleteFeedback, dropWaiting, type FeedbackItem, feedbackPicture, listFeedback, markFeedback, sawFeedback, sayFeedback, type Step, unsayFeedback, unseen, useFeedback } from './feedback'
import { FeedbackKey } from './FeedbackKey'
import { twoApps, useAccount } from './state'

interface Who {
  name: string
  email: string
  phone: string
  what: string
}

/** `theirs`: how it reads to whoever sent it. */
const STEPS: Record<Step, { tone: string; ours: string; theirs: string }> = {
  new: { tone: 'blue', ours: 'New', theirs: 'Sent' },
  looking: { tone: 'warn', ours: 'Looking at it', theirs: 'Being looked at' },
  done: { tone: 'ok', ours: 'Done', theirs: 'Done' },
  no: { tone: '', ours: 'Not doing', theirs: 'Not for now' },
}
const TONE: Record<FeedbackKind, string> = { problem: 'bad', idea: 'accent', improvement: 'ok', question: 'blue' }
type Which = 'open' | 'done' | 'all'
const isOpen = (x: FeedbackItem) => x.status === 'new' || x.status === 'looking'

async function peopleFor(ids: ID[]): Promise<Record<ID, Who>> {
  if (!ids.length) return {}
  const [{ data: people }, { data: firms }] = await Promise.all([db.from('profiles').select('id,name,email,phone,role,firm_id').in('id', ids), db.from('firms').select('id,name')])
  const firm = Object.fromEntries(((firms as { id: ID; name: string }[] | null) ?? []).map((f) => [f.id, f.name]))
  return Object.fromEntries(((people as { id: ID; name: string; email: string; phone: string; role: string; firm_id: ID | null }[] | null) ?? []).map((p) => [p.id, { name: p.name || p.email, email: p.email, phone: p.phone, what: p.role === 'customer' ? 'Customer' : [p.role === 'creator' ? 'You' : p.role === 'employee' ? 'Certiphase' : 'Engineer', p.firm_id && firm[p.firm_id]].filter(Boolean).join(', ') }]))
}

export default function FeedbackScreen() {
  const me = useAccount((s) => s.me)
  const synced = useAccount((s) => s.synced)
  const waiting = useFeedback((s) => s.waiting)
  const [list, setList] = useState<FeedbackItem[]>()
  const [who, setWho] = useState<Record<ID, Who>>({})
  const [wrong, setWrong] = useState(false)
  const [which, setWhich] = useState<Which>('open')
  const [q, setQ] = useState('')
  /** New when the page was opened: they stay marked until it is left. */
  const [fresh, setFresh] = useState<Set<ID>>(new Set())
  const creator = me?.role === 'creator'
  /** Where somebody has both of them, it says which one each of these is about, and either can be looked at by itself. */
  const both = twoApps(me)
  const app = useFeedback((s) => (both ? s.app : undefined))
  const load = useCallback(async () => {
    try {
      const got = await listFeedback()
      setList(got)
      setWrong(false)
      if (creator) setWho(await peopleFor([...new Set(got.map((x) => x.user_id))]))
      const now = got.filter((x) => unseen(x, !!creator)).map((x) => x.id)
      if (now.length) {
        setFresh((was) => new Set([...was, ...now]))
        void sawFeedback(now)
      }
    } catch {
      setWrong(true)
    }
  }, [creator])
  // when it is opened, when one that was waiting has gone, and each time the account is looked at
  useEffect(() => void load(), [load, waiting.length, synced])
  // the choice is for as long as the page is open
  useEffect(() => () => useFeedback.setState({ app: undefined }), [])
  if (!me) return null

  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const found = (list ?? []).filter((x) => {
    const w = who[x.user_id]
    const all = [x.words, APPS[appOf(x.place)], x.place, x.device, KINDS[x.kind].label, w?.name, w?.email, w?.what, ...x.talk.map((t) => t.words)].join(' ').toLowerCase()
    return (!app || appOf(x.place) === app) && words.every((k) => all.includes(k))
  })
  // one with something new on it is there to be read, wherever it has got to
  const shown = found.filter((x) => !creator || which === 'all' || (which === 'open' ? isOpen(x) || fresh.has(x.id) : !isOpen(x)))
  const open = list?.filter((x) => isOpen(x) && (!app || appOf(x.place) === app)).length ?? 0
  const about = (a: AppName) => list?.filter((x) => appOf(x.place) === a && (!creator || isOpen(x))).length ?? 0
  const asWords = (x: FeedbackItem) => {
    const w = who[x.user_id]
    return [inWords({ ...x, ...(both ? { place: [APPS[appOf(x.place)], pageOf(x.place)].filter(Boolean).join(': ') } : {}), pics: x.pictures, when: fmtDate(x.made_at), who: w && `${w.name} (${w.what})` }), ...x.talk.map((t) => `${t.by === 'creator' ? 'You' : (w?.name ?? 'They')} said: ${t.words}`)].join('\n')
  }

  return (
    <>
      <div className="topbar">
        <div className="title">Feedback</div>
        <div className="grow" />
        <button className="btn primary sm" onClick={() => tellUs()} data-tour="tell-us">
          <Plus size={16} /> {creator ? 'Note something' : 'Say something'}
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 820 }}>
          <p className="small muted">{creator ? 'What people have said about EProject and about Certiphase, in the one list, each marked with the app it is about. Answer them here, and say where each has got to: they see both. Only you can see all of these.' : both ? 'Something wrong with EProject or Certiphase, or an idea for either? What you say in each is kept here, with what comes back.' : 'Something wrong with the app, or an idea for it? Say so here, and see what comes back.'}</p>
          {creator && <FeedbackKey />}
          {wrong && <div className="issue warn">This page cannot be brought up to date just now. Anything you send is kept, and goes when it can.</div>}
          {creator && !!list?.length && (
            <div className="row wrap" style={{ gap: 8 }}>
              <Seg<Which>
                value={which}
                onChange={setWhich}
                options={[
                  { value: 'open', label: `To do${open ? ` · ${open}` : ''}` },
                  { value: 'done', label: 'Dealt with' },
                  { value: 'all', label: 'All' },
                ]}
              />
              <span className="grow" />
              {shown.length > 0 && (
                <button className="btn sm" onClick={() => void copyWords(shown.map(asWords).join('\n\n———\n\n'), `${shown.length === 1 ? 'It has' : `All ${shown.length} have`} been copied, to paste to whoever puts them right.`)}>
                  <Copy size={15} /> Copy {shown.length === 1 ? 'it' : `these ${shown.length}`}
                </button>
              )}
            </div>
          )}
          {both && !!list?.length && (app || (about('eproject') > 0 && about('certiphase') > 0)) && (
            <Seg<AppName | 'both'>
              value={app ?? 'both'}
              onChange={(v) => useFeedback.setState({ app: v === 'both' ? undefined : v })}
              options={[
                { value: 'both', label: 'Both apps' },
                ...(['eproject', 'certiphase'] as const).map((value) => ({ value, label: `${APPS[value]}${about(value) ? ` · ${about(value)}` : ''}` })),
              ]}
            />
          )}
          {(list?.length ?? 0) > 6 && (
            <div className="row" style={{ gap: 8 }}>
              <Search size={17} color="var(--muted)" />
              <input className="input grow" type="search" placeholder={creator ? 'A word, a person, a page…' : 'A word, a page…'} aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          )}
          {waiting.map((x) => (
            <div key={x.id} className="card who" data-feedback={x.id}>
              <div className="who-line">
                <span className={`chip ${TONE[x.kind]}`}>{KINDS[x.kind].label}</span>
                <span className="grow small muted two-lines">{both && <AppChip of={x.place} />}{both ? pageOf(x.place) : x.place}</span>
                <span className="chip warn">Waiting for a signal</span>
              </div>
              <p className="said">{x.words}</p>
              <div className="acts">
                <button className="btn sm" onClick={async () => (await confirmDialog('Throw this away?', 'It has not been sent.', 'Throw away')) && (await dropWaiting(x.id))}>
                  <Trash2 size={15} /> Do not send it
                </button>
              </div>
            </div>
          ))}
          {!list && !wrong && <div className="muted">Loading…</div>}
          {list && !shown.length && !waiting.length && (
            <Empty icon={<MessageSquareWarning size={28} />} title={list.length ? (q ? 'Nothing matches' : which === 'open' ? 'All dealt with' : 'Nothing here') : creator ? 'Nobody has said anything yet' : 'You have not said anything yet'} text={list.length ? undefined : creator ? 'Engineers and customers can do it from any page: More, then Feedback. Employees do it from Certiphase, and that comes here too.' : 'It goes straight to whoever runs the app.'} />
          )}
          <Some rows={shown} first={20} every={`${which}:${app ?? ''}:${q}`}>
            {(rows) => rows.map((x) => <Item key={x.id} x={x} both={both} who={creator ? who[x.user_id] : undefined} mine={x.user_id === me.id} creator={!!creator} fresh={fresh.has(x.id)} onChange={load} onCopy={() => void copyWords(asWords(x))} />)}
          </Some>
        </div>
      </div>
    </>
  )
}

/** Which of the two apps it is about. */
const AppChip = ({ of }: { of: string }) => <b className={`app-chip ${appOf(of)}`}>{APPS[appOf(of)]}</b>

function Item({ x, both, who, mine, creator, fresh, onChange, onCopy }: { x: FeedbackItem; both: boolean; who?: Who; mine: boolean; creator: boolean; fresh: boolean; onChange: () => Promise<void>; onCopy: () => void }) {
  const [doing, setDoing] = useState<'say' | 'change'>()
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState(false)
  const [pic, setPic] = useState<number>()
  const step = STEPS[x.status]
  const doIt = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    const ok = await tryTo(fn, done)
    setBusy(false)
    if (ok) setDoing(undefined)
    await onChange()
  }
  const start = (what: 'say' | 'change') => {
    setWords(what === 'change' ? x.words : '')
    setDoing(what)
  }
  return (
    <div className={`card who ${fresh ? 'fresh' : ''}`} data-feedback={x.id}>
      <div className="who-line">
        <span className={`chip ${TONE[x.kind]}`}>{KINDS[x.kind].label}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          {who && <div className="bold two-lines">{mine ? 'You' : who.name}</div>}
          <div className="tiny muted two-lines">
            {both && <AppChip of={x.place} />}
            {[both ? pageOf(x.place) : x.place, !mine && who?.what, fmtDate(x.made_at)].filter(Boolean).join(' · ')}
          </div>
        </div>
        <span className={`chip ${step.tone}`}>{creator ? step.ours : step.theirs}</span>
      </div>
      <p className="said">{x.words}</p>
      {x.pictures > 0 && (
        <div className="photo-row">
          {Array.from({ length: x.pictures }, (_, i) => (
            <Shot key={i} id={x.id} n={i + 1} onOpen={() => setPic(i + 1)} />
          ))}
        </div>
      )}
      {creator && (x.device || x.trouble) && (
        <details className="tiny muted">
          <summary>{x.device.split(' · ').slice(0, 3).join(' · ') || 'What the app noticed'}</summary>
          <div style={{ marginTop: 4 }}>{x.device}</div>
          {x.trouble && <pre className="tiny trouble">{x.trouble}</pre>}
        </details>
      )}
      {x.talk.map((t, i) => {
        const own = (t.by === 'creator') === creator
        return (
          <div key={i} className={`said-back ${own ? 'own' : ''}`}>
            <div className="tiny muted row" style={{ gap: 6 }}>
              <span className="grow">
                {own ? 'You' : creator ? (who?.name ?? 'They') : 'From the creator'} · {fmtDate(t.at)}
              </span>
              {own && (
                <button className="icon-btn sm" disabled={busy} aria-label="Take this back" title="Take this back" onClick={async () => (await confirmDialog('Take this back?', 'It goes from both sides.', 'Take it back')) && (await doIt(() => unsayFeedback(x.id, i)))}>
                  <X size={14} />
                </button>
              )}
            </div>
            <p className="said">{t.words}</p>
          </div>
        )
      })}
      {creator && (
        <Seg<Step> value={x.status} onChange={(v) => void doIt(() => markFeedback(x.id, v))} options={(Object.keys(STEPS) as Step[]).map((value) => ({ value, label: STEPS[value].ours }))} />
      )}
      <div className="acts">
        <button className={`btn sm ${creator && !x.talk.length && x.status === 'new' && !mine ? 'primary' : ''}`} onClick={() => start('say')}>
          <Reply size={15} /> {creator && !mine ? 'Answer' : 'Add to it'}
        </button>
        {mine && x.status === 'new' && (
          <button className="btn sm" onClick={() => start('change')}>
            <Pencil size={15} /> Change it
          </button>
        )}
        {creator && (
          <button className="btn sm" onClick={onCopy}>
            <Copy size={15} /> Copy
          </button>
        )}
        {creator && !mine && who?.phone && (
          <a className="btn sm" href={`tel:${who.phone.replace(/[^\d+]/g, '')}`}>
            Call
          </a>
        )}
        <button className="btn sm ghost danger" disabled={busy} onClick={async () => (await confirmDialog('Take this away?', creator && !mine ? 'It goes from their page as well as yours. To keep it, mark it as done instead.' : 'It goes from the creator’s page as well as yours.', 'Take it away')) && (await doIt(() => deleteFeedback(x), 'Taken away.'))}>
          <Trash2 size={15} /> {creator ? 'Delete' : 'Take it away'}
        </button>
      </div>
      {doing && (
        <Modal
          title={doing === 'change' ? 'Change it' : creator && !mine ? `Answer ${who?.name ?? 'them'}` : 'Add to it'}
          onClose={() => setDoing(undefined)}
          draft
          footer={
            <>
              {doing === 'say' && creator && isOpen(x) && (
                <button className="btn" disabled={busy || !words.trim()} onClick={() => void doIt(async () => (await sayFeedback(x.id, words), await markFeedback(x.id, 'done')), 'Answered, and marked as done.')}>
                  <Check size={16} /> Send, and it is done
                </button>
              )}
              <button className="btn primary" disabled={busy || !words.trim()} onClick={() => void doIt(() => (doing === 'change' ? changeFeedback(x.id, { ...x, words }) : sayFeedback(x.id, words)), doing === 'change' ? 'Changed.' : 'Sent.')}>
                {busy ? 'Sending…' : doing === 'change' ? 'Save' : 'Send'}
              </button>
            </>
          }
        >
          <div className="col gap12">
            {doing === 'say' && <p className="said small muted">{x.words}</p>}
            <Text label={doing === 'change' ? 'What you said' : creator && !mine ? 'Your answer' : 'What else there is to say'} area rows={5} value={words} onChange={(v) => setWords(v.slice(0, 4000))} />
          </div>
        </Modal>
      )}
      {pic && <Big id={x.id} n={pic} onClose={() => setPic(undefined)} />}
    </div>
  )
}

/** The picture, fetched when it is wanted. Null: it could not be. */
function usePicture(id: ID, n: number, wanted = true): string | null | undefined {
  const [src, setSrc] = useState<string | null>()
  useEffect(() => {
    if (!wanted) return
    let url: string | undefined
    let live = true
    void feedbackPicture(id, n)
      .catch(() => undefined)
      .then((b) => {
        if (!live) return
        url = b && URL.createObjectURL(b)
        setSrc(url ?? null)
      })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, n, wanted])
  return src
}

function Shot({ id, n, onOpen }: { id: ID; n: number; onOpen: () => void }) {
  const [box, near] = useNear<HTMLButtonElement>()
  const src = usePicture(id, n, near)
  return (
    <button ref={box} className="photo-thumb" onClick={onOpen} disabled={!src} aria-label={`Picture ${n}`}>
      {src ? <img src={src} alt="" /> : <span className="photo-none tiny">{src === null ? 'Not here yet' : ''}</span>}
    </button>
  )
}

function Big({ id, n, onClose }: { id: ID; n: number; onClose: () => void }) {
  const src = usePicture(id, n)
  const { toast } = useStore.getState()
  useEffect(() => {
    if (src === null) toast('That picture could not be fetched just now.')
  }, [src, toast])
  return (
    <Modal wide title={`Picture ${n}`} onClose={onClose}>
      {src ? <img src={src} alt={`Picture ${n}`} style={{ display: 'block', maxWidth: '100%', margin: '0 auto', borderRadius: 8 }} /> : <div className="muted">Loading…</div>}
    </Modal>
  )
}
