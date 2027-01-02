// The chat with EProject's AI: the panel that both sides of the app have (Panel.tsx), with what there is only here. What it can be
// asked is about the build that is open, what it has done is to be seen on the plan, and a plan can be drawn for it by hand.

import { Camera, ClipboardCheck, FileText, House, Images, Monitor, PencilRuler, Undo2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useAccount } from '../account/state'
import { openJob } from '../features/explaining'
import { pageCalled } from '../features/pages'
import { readOnly, useStore } from '../model/store'
import type { ID } from '../model/types'
import { confirmDialog, dialogOpen, useOver } from '../ui/kit'
import { lookForAi } from './ask'
import { addView, holding } from './attach'
import { BuildAsk } from './BuildAsk'
import { canUndo, engine, send, undoAll } from './chat'
import { Choose } from './Choose'
import { jobMade } from './doing'
import { type Front, FrontOf } from './front'
import { MadeCard } from './MadeCard'
import { Asks, ChatPanel, type Parts, Sent } from './Panel'
import { Pics } from './Pics'
import { PickModel } from './PickModel'
import { SketchSheet } from './SketchSheet'
import { openMySpend } from './spend'
import { type Att, besidePage, closeAi, does, openAi, putAway, useAi } from './state'

const front: Front = {
  store: useAi,
  engine,
  hold: holding,
  look: lookForAi,
  open: openAi,
  close: closeAi,
  away: putAway,
  toast: (words) => useStore.getState().toast(words),
  ask: ({ title, words, yes, bad, act }) => void confirmDialog(title, words, yes, !!bad).then((ok) => ok && act()),
  under: dialogOpen,
  useBack: useOver,
  useWays() {
    const role = useAccount((s) => s.me?.role)
    const job = useStore((s) => s.project?.id)
    return useCallback(
      (words) => {
        const p = useStore.getState().project
        return words.length < 40 ? pageCalled(words, role, p && p.id === job ? p : undefined)?.run : undefined
      },
      [role, job],
    )
  },
}

type Sheet = 'build' | 'model' | { draw?: Att } | { pics: number }

export default function Chat() {
  const [sheet, setSheet] = useState<Sheet>()
  const shut = () => setSheet(undefined)
  const parts: Parts = {
    start: <Start onBuild={() => setSheet('build')} />,
    what: 'Claude can answer questions, work out sizes, and build a whole property from photos and plans.',
    made: (id) => (jobMade(id) ? <JobMade id={jobMade(id)!} /> : <MadeCard id={id} />),
    after: <After />,
    tiles: (done) => <Tiles done={done} onSheet={setSheet} />,
    add: 'Add photos or a plan',
    asks: (p) => p.kind !== 'view' && p.kind !== 'sketch',
    onModel: () => setSheet('model'),
    onPics: (pics) => setSheet({ pics }),
    onLimit: openMySpend,
    long: 'A whole property takes a few minutes. You can use the rest of the app meanwhile, but keep it open.',
  }
  return (
    <FrontOf.Provider value={front}>
      <ChatPanel parts={parts}>
        {sheet === 'build' && <BuildAsk onClose={shut} onSend={() => (shut(), void send())} />}
        {sheet === 'model' && <PickModel onClose={shut} />}
        {typeof sheet === 'object' && 'pics' in sheet && <Pics at={sheet.pics} onClose={shut} onDraw={(att) => setSheet({ draw: att })} />}
        {typeof sheet === 'object' && 'draw' in sheet && <SketchSheet was={sheet.draw} onClose={shut} />}
      </ChatPanel>
    </FrontOf.Provider>
  )
}

/** A job that it has made or changed, for as long as it is on the build that is open: the way to it. */
function JobMade({ id }: { id: ID }) {
  const there = useStore((s) => !!s.project?.explains?.some((e) => e.id === id))
  if (!there) return null
  const go = () => {
    if (!besidePage()) putAway()
    openJob(id)
  }
  return (
    <div className="ai-made">
      <button type="button" className="btn sm" onClick={go}>
        <ClipboardCheck size={15} /> Go through it
      </button>
    </div>
  )
}

/** Where to see what was done, and the way back from it. */
function After() {
  const turn = useAi((s) => s.turn)
  const job = useStore((s) => s.project?.id)
  const drawn = useStore((s) => !!s.project && !s.project.only)
  const undoable = useStore(() => canUndo())
  const see = (mode: '2d' | '3d' | 'walk') => {
    useStore.getState().setUi({ screen: 'project', tab: 'model', mode, ...(mode === '2d' ? { face: 'plan' as const } : {}), selection: null })
    if (!besidePage()) putAway()
  }
  const made = !!turn?.drawn && turn.job === job && drawn
  if (!made && !undoable) return null
  return (
    <div className="ai-made">
      {made && (
        <>
          <button type="button" className="btn sm" onClick={() => see('2d')}>
            Plan
          </button>
          <button type="button" className="btn sm" onClick={() => see('3d')}>
            3D
          </button>
          <button type="button" className="btn sm" onClick={() => see('walk')}>
            Walk
          </button>
        </>
      )}
      <span className="grow" />
      {undoable && (
        <button type="button" className="btn sm" onClick={undoAll}>
          <Undo2 size={15} /> Undo it all
        </button>
      )}
    </div>
  )
}

/** What it can be asked, before anything has been. */
function Start({ onBuild }: { onBuild: () => void }) {
  const role = useAccount((s) => s.me?.role)
  const job = useStore((s) => s.project)
  const locked = useStore(readOnly)
  const can = useAi((s) => s.can)
  const shut = !!can?.why || can?.may === false
  const trade = role !== 'customer'
  /** One that has it do something is only there where it does that for them. */
  const asks = (
    trade
      ? job && !locked
        ? ['Check the circuits on this build against BS 7671', ['Put a double socket each side of the bed in bedroom 1', 'change'], ['Make a job for putting a double socket in the kitchen', 'jobs'], ['Make a gaming chair for my library', 'library'], 'What is still to be done on this build?']
        : ['What cable does a 9.5 kW shower need, 18 m from the board?', 'What do I need to put right before I can issue an EICR?', ['Make a gaming chair for my library', 'library'], 'How do I send a build to another engineer?']
      : job
        ? ['What is each fuse for?', ['I would like another double socket in the kitchen', 'suggest'], ['Make a job that shows where I want a light in the hall', 'show_job'], 'Where is the fuse board?']
        : ['What do C1, C2 and C3 mean on a report?', 'How do I ask for some work to be done?', 'What is an RCD, and how do I test mine?']
  ).flatMap((x) => (typeof x === 'string' ? [x] : does(can, x[1]) ? [x[0]] : []))
  const builds = does(can, 'build')
  return (
    <div className="ai-start">
      <p>{trade ? (builds || does(can, 'change') ? 'Ask about a build, the regs or this app, or have it do the work for you. Whatever it does can be undone.' : 'Ask about a build, the regs or this app.') : 'Ask about your build, a report, or this app.'}</p>
      {trade && builds && !shut && (
        <button type="button" className="ai-build" onClick={onBuild}>
          <House size={22} />
          <span>
            <b>Build a property</b>
            <span className="small muted">From photos, a floor plan, or what you tell it</span>
          </span>
        </button>
      )}
      <Asks of={shut ? [] : asks} />
      <Sent made="It only knows how to do a few things, but what it does to the build is really done." />
    </div>
  )
}

/** What can go with what is being written. */
function Tiles({ done, onSheet }: { done: () => void; onSheet: (s: Sheet) => void }) {
  const can = useAi((s) => s.can)
  const role = useAccount((s) => s.me?.role)
  const drawing = useStore((s) => s.ui.screen === 'project' && s.ui.tab === 'model' && !!s.project && !s.project.only)
  return (
    <>
      <Choose icon={<Camera size={20} />} label="Take a photo" camera onFiles={done} />
      <Choose icon={<Images size={20} />} label="Photos" onFiles={done} />
      <Choose icon={<FileText size={20} />} label="Floor plan" as="plan" pdf onFiles={done} />
      <button type="button" className="ai-tile" onClick={() => (done(), onSheet({}))}>
        <PencilRuler size={20} />
        <span>Draw a plan</span>
      </button>
      {drawing && (
        <button type="button" className="ai-tile" onClick={() => (done(), void addView())}>
          <Monitor size={20} />
          <span>My drawing</span>
        </button>
      )}
      {role !== 'customer' && does(can, 'build') && (
        <button type="button" className="ai-tile" onClick={() => (done(), onSheet('build'))}>
          <House size={20} />
          <span>Build a property</span>
        </button>
      )}
    </>
  )
}
