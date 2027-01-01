// What a customer has in place of an electrician's tools: a button to show what they would like where they would like it, and
// one for a job, told scene by scene. The first brings up a tray of the things people ask for. Each one tapped into place stands on their build in a colour of
// its own until it is sent, and nothing about the drawing itself is changed by it.

import { ArrowRight, ClipboardPlus, HandHelping, MousePointer2, Undo2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { sendExplain, showJob, wantsNotSent } from '../features/explaining'
import { useScene } from '../features/scene'
import { useNoBlanks, WishTray } from '../features/Wishes'
import { allNotSent, notSent } from '../model/explain'
import { useProject, useStore, useUi } from '../model/store'
import { useIsPhone } from '../ui/kit'
import { sayRoom } from '../ui/room'
import { lookForPapers, usePapers } from './papers'
import { answersInStep, inHand, inStep, leaveIt } from './proposing'
import { lookForRequests, useRequests } from './requests'

export default function Propose() {
  const p = useProject()
  const ui = useUi()
  const past = useStore((s) => s.past.length)
  const { setUi, undo } = useStore.getState()
  const phone = useIsPhone()
  const { list, wrong } = useRequests()
  const ref = useRef<HTMLDivElement>(null)

  // what they have asked for is the same on every device of theirs, and goes from here once it is over with
  useEffect(() => void (useRequests.getState().list ?? lookForRequests()), [])
  useEffect(() => {
    if (list && !wrong) inStep(list)
  }, [list, wrong, p.id])
  const papers = usePapers((s) => s.list)
  const offered = !!p.wishes?.some((w) => w.offer)
  useEffect(() => void (offered && !usePapers.getState().list && lookForPapers()), [offered])
  useEffect(() => {
    if (papers) answersInStep(papers)
  }, [papers, p.wishes])

  // everything else over the drawing keeps clear of it, as it does of an electrician's tools
  useLayoutEffect(() => {
    const el = ref.current
    const ws = el?.closest('.workspace') as HTMLElement | null
    if (!el || !ws) return
    const tell = () => sayRoom(ws)
    tell()
    const watch = new ResizeObserver(tell)
    watch.observe(el)
    watch.observe(ws)
    return () => {
      watch.disconnect()
      sayRoom(ws, el)
    }
  }, [phone])

  useNoBlanks()

  const folded = useScene((s) => s.folded)

  const was = ui.wishFor ? list?.find((r) => r.id === ui.wishFor) : undefined
  const mine = useMemo(() => wantsNotSent(p, ui.wishFor).length, [p, ui.wishFor])
  /** The job that goes with what they are putting right; and otherwise every one that is not sent, each of which goes by itself. */
  const told = was ? notSent(p, was.id) : undefined
  const jobs = was ? (told ? 1 : 0) : allNotSent(p).length
  const toSend = mine + jobs
  const adding = ui.tool === 'wish'
  const busy = adding || toSend > 0 || !!was || past > 0
  const job = () => showJob(was?.id)
  const send = () => (jobs > 1 ? setUi({ tab: 'jobs' }) : void sendExplain())
  const tool = (label: string, icon: ReactNode, act: () => void, more: { on?: boolean; off?: boolean; tour?: string; title?: string; cls?: string } = {}) => (
    <button className={`tool ${phone ? 'tab' : ''} ${more.on ? 'on' : ''} ${more.cls ?? ''}`} onClick={act} disabled={more.off} aria-pressed={more.on} title={more.title ?? label} data-tour={more.tour}>
      {icon}
      <span>{label}</span>
    </button>
  )
  const row = busy ? (
    <>
      {tool('Look', <MousePointer2 size={19} />, () => setUi({ tool: 'select' }), { on: !adding, title: 'Look round, and tap a thing to see what it is' })}
      {tool('Propose', <HandHelping size={19} />, () => setUi(inHand()), { on: adding, tour: 'propose', title: 'Show where you would like something' })}
      {tool(told ? 'The job' : 'New job', <ClipboardPlus size={19} />, job, { tour: 'explain', title: told ? 'Go through the job that you sent with it, and change it' : 'Go from place to place, point at each thing and say what you would like done there' })}
      {tool('Undo', <Undo2 size={19} />, undo, { off: !past, tour: 'undo' })}
      {was &&
        tool('Cancel', <X size={19} />, () => leaveIt(list), { title: 'Leave it as you sent it' })}
      {tool(was ? 'Save' : toSend ? `Send ${toSend}` : 'Send', <ArrowRight size={19} />, send, { off: !toSend, tour: 'propose-send', title: was ? 'Save what you have changed' : jobs > 1 ? 'Choose which of your jobs to send' : 'Send what you have shown', cls: toSend ? 'wish-send' : '' })}
    </>
  ) : (
    <>
      {tool('Propose work', <HandHelping size={19} />, () => setUi(inHand()), { tour: 'propose', title: 'Show where you would like a socket, a light, or anything else' })}
      {tool('New job', <ClipboardPlus size={19} />, job, { tour: 'explain', title: 'Go from place to place, point at each thing and say what you would like done there' })}
    </>
  )
  return (
    <>
      {/* while a job is being made or gone through, what there is to press is with its words (see ScenePanel.tsx). With those folded away this is there again */}
      <div ref={ref} hidden={ui.tool === 'explain' || (!!ui.through && !folded)} className={`float toolbar dock wish-dock ${phone ? 'dk-bar' : 'dk-side'} ${busy ? 'dk-grouped' : 'dk-shut'}`} data-tour="wish-dock">
        {phone && busy ? <div className="dock-tabs">{row}</div> : busy ? <div className="dock-col one">{row}</div> : row}
      </div>
      {adding && <WishTray says={mine ? `${mine} not sent yet` : 'Nothing is sent until you press Send'} />}
    </>
  )
}
