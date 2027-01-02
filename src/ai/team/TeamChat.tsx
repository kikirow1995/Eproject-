// The chat with the AI on the Certiphase side: the panel that both sides of the app have (../Panel.tsx), with what there is only here. What
// it can be asked is about the jobs, the hours and the money of the company, and whatever it has done is on the pages there. It is
// drawn inside the section, so it has its colours, and whatever opens over it is one of the section's own sheets.

import { ArrowRight, Camera, FileText, Images, ReceiptText, Trash2, Undo2 } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { placeIn, wayTo } from '../../certiphase/ai'
import { listOf, useCp, useMe } from '../../certiphase/data/store'
import type { All } from '../../certiphase/model/types'
import { full } from '../../certiphase/model/when'
import { Area, Btn, Chip, Sheet, sure, Text } from '../../certiphase/ui/kit'
import { close, go, isHere, lies, open, type Place, say, useNav } from '../../certiphase/ui/nav'
import { titleOf } from '../../certiphase/ui/ways'
import { Choose, KIND } from '../Choose'
import { type Front, FrontOf } from '../front'
import { pictureFor } from '../holding'
import { Asks, ChatPanel, type Parts, Sent } from '../Panel'
import { Models } from '../PickModel'
import { type Att, besidePage, does } from '../state'
import { lookForTeamAi } from './ask'
import { asksOf } from './asks'
import { canUndo, engine, holding, undoAll } from './chat'
import { closeTeamAi, openTeamAi, putTeamAway, useTeamAi } from './state'
import './team.css'

const front: Front = {
  store: useTeamAi,
  engine,
  hold: holding,
  look: lookForTeamAi,
  open: openTeamAi,
  close: closeTeamAi,
  away: putTeamAway,
  toast: (words) => say(words),
  ask: ({ title, words, yes, bad, act }) => sure({ title, children: words, yes, as: bad ? 'stop' : 'lead', act }),
  under: () => useNav.getState().sheets.length > 0,
  useBack(back) {
    const now = useRef(back)
    useEffect(() => void (now.current = back))
    const up = !!back
    useEffect(() => (up ? lies(() => now.current?.()) : undefined), [up])
  },
  useWays: () => way,
}
const gone = ({ page, ...more }: Place) => go(page, more)
const way = (words: string): (() => void) | undefined => {
  const to = wayTo(words)
  return to && (() => gone(to))
}

/** What is not drawn inside the panel has what is said of it in the same words and colours all the same. */
const Ours = ({ children }: { children: ReactNode }) => (
  <div className="cp-guest ai-team">
    <FrontOf.Provider value={front}>{children}</FrontOf.Provider>
  </div>
)

export default function TeamChat() {
  const boss = useMe().boss
  const parts: Parts = {
    start: <Start />,
    what: 'Claude can answer questions about your jobs, hours and money, and put in jobs, visits, hours, receipts and invoices for you.',
    made: (id) => <Made made={id} />,
    after: <After />,
    tiles: (done) => <Tiles done={done} />,
    add: 'Add photos or a receipt',
    asks: (p) => p.kind === 'photo' || p.kind === 'page',
    onModel: () => open(<Which boss={boss} />),
    onPics: (at) => open(<WhatItIs at={at} />),
    long: 'You can carry on in the rest of the app meanwhile, but keep it open.',
  }
  return (
    <Ours>
      <ChatPanel parts={parts} />
    </Ours>
  )
}

/** What a page is called on the button that opens it. Nothing, where it is of something that has gone. */
function named(all: All, { page, id, day }: Place, boss: boolean): string | undefined {
  if (page === 'job') return all.jobs[id ?? '']?.number
  if (page === 'client') return all.clients[id ?? '']?.name
  if (page === 'person') return all.staff[id ?? '']?.name
  return `${titleOf(page, boss)}${day && page !== 'costs' ? ` for ${full(day)}` : ''}`
}
/** Under the last line about something that it did: the way to it. */
function Made({ made }: { made: string }) {
  const to = placeIn(made)
  const name = useCp((s) => to && named(s.all, to, s.me.boss))
  if (!to || !name) return null
  const see = () => {
    if (!besidePage()) putTeamAway()
    gone(to)
  }
  return (
    <div className="ai-made">
      <button type="button" className="btn sm" onClick={see}>
        Open {name} <ArrowRight size={14} />
      </button>
    </div>
  )
}
/** The way back from all that was done for the last thing asked. */
function After() {
  const [busy, setBusy] = useState(false)
  useTeamAi((s) => s.turn)
  if (!busy && !canUndo()) return null
  return (
    <div className="ai-made">
      <span className="grow" />
      <button type="button" className="btn sm" disabled={busy} onClick={() => (setBusy(true), void undoAll().finally(() => setBusy(false)))}>
        <Undo2 size={15} /> {busy ? 'Taking it back…' : 'Undo it all'}
      </button>
    </div>
  )
}

// ───────────────────────── before anything has been said ─────────────────────────

/** What it can be asked from the page that they are on. One that has it do something is only there where it does that for them. */
function Start() {
  const { boss } = useMe()
  const can = useTeamAi((s) => s.can)
  const at = useNav((s) => s.at)
  const job = useCp((s) => (at.page === 'job' ? s.all.jobs[at.id ?? ''] : undefined))
  const last = useCp((s) => (boss && !job ? listOf(s.all, 'jobs').some((j) => j.status === 'finished') : false))
  const asks = asksOf(boss, !!job, last).filter(([, skill]) => !skill || does(can, skill))
  const shut = !!can?.why || can?.may === false
  return (
    <div className="ai-start">
      <p>{boss ? 'Ask about jobs, hours, clients or money, or have it put things in for you. Whatever it does can be undone.' : 'Ask about your jobs, hours or leave, or have it put things in for you. Whatever it does can be undone.'}</p>
      <Asks of={shut ? [] : asks.map(([words]) => words)} />
      <Sent made="It only knows how to do a few things, but what it does here is really done." />
    </div>
  )
}

/** What can go with what is being written. */
function Tiles({ done }: { done: () => void }) {
  return (
    <>
      <Choose icon={<Camera size={20} />} label="Take a photo" camera onFiles={done} />
      <Choose icon={<Images size={20} />} label="Photos" onFiles={done} />
      <Choose icon={<ReceiptText size={20} />} label="Receipt" pdf onFiles={(got) => (done(), got.forEach((p) => holding.about(p.key, { label: 'Receipt' })))} />
      <Choose icon={<FileText size={20} />} label="PDF" pdf onFiles={done} />
    </>
  )
}

// ───────────────────────── what opens over it ─────────────────────────

/** Which Claude answers, and how hard it thinks first. */
function Which({ boss }: { boss: boolean }) {
  return (
    <Sheet
      title="Which Claude"
      loses={false}
      foot={
        <>
          {boss && isHere() && (
            <Btn onClick={() => (besidePage() || putTeamAway(), go('access'))}>Who can use it</Btn>
          )}
          <Btn as="lead" onClick={close}>
            Done
          </Btn>
        </>
      }
    >
      <Ours>
        <Models />
      </Ours>
    </Sheet>
  )
}

const NAMES = ['Receipt', 'Supplier invoice', 'Before', 'During', 'After', 'Drawing', 'Certificate', 'Fault']
/** What one of the pictures is, and anything to know about it. */
function WhatItIs({ at }: { at: number }) {
  const pics = useTeamAi((s) => s.draft.pics)
  const [key, setKey] = useState(pics[at]?.key)
  const [src, setSrc] = useState<{ key: string; data?: string }>()
  const n = Math.max(0, pics.findIndex((p) => p.key === key))
  const p = pics[n] as Att | undefined
  const none = !p
  useEffect(() => {
    if (none) close()
  }, [none])
  const is = p?.key
  useEffect(() => {
    let on = true
    if (is) void pictureFor(is).then((data) => on && setSrc({ key: is, data }))
    return () => void (on = false)
  }, [is])
  if (!p) return null
  const last = n === pics.length - 1
  return (
    <Sheet
      title={pics.length > 1 ? `Picture ${n + 1} of ${pics.length}` : 'What it is'}
      loses={false}
      foot={
        <>
          <Btn
            as="plain"
            icon="Take it off"
            onClick={() => {
              setKey((pics[n + 1] ?? pics[n - 1])?.key)
              void holding.drop([p.key])
            }}
          >
            <Trash2 size={18} />
          </Btn>
          {pics.length > 1 && (
            <Btn disabled={!n} onClick={() => setKey(pics[n - 1].key)}>
              Back
            </Btn>
          )}
          <Btn as="lead" onClick={() => (last ? close() : setKey(pics[n + 1].key))}>
            {last ? 'Done' : 'Next'}
          </Btn>
        </>
      }
    >
      <div className="ai-team-pic">
        <img src={(src?.key === p.key && src.data) || p.thumb} alt={p.label || KIND[p.kind]} />
      </div>
      <div className="cp-chips" role="group" aria-label="What it is">
        {NAMES.map((name) => (
          <Chip key={name} on={p.label === name} press={() => holding.about(p.key, { label: p.label === name ? '' : name })}>
            {name}
          </Chip>
        ))}
      </div>
      <Text label="Or in your own words" value={NAMES.includes(p.label) ? '' : p.label} maxLength={80} set={(label) => holding.about(p.key, { label })} />
      <Area label="Anything to know about it" optional rows={2} value={p.note} set={(note) => holding.about(p.key, { note: note.slice(0, 1900) })} />
    </Sheet>
  )
}
