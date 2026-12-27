// What a customer has in place of an electrician's tools: one button, to show what they would like where they would like it.
// Pressed, it brings up a tray of the things people ask for. Each one tapped into place stands on their build in a colour of
// its own until it is sent, and nothing about the drawing itself is changed by it.

import { ArrowRight, HandHelping, MousePointer2, Undo2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useNoBlanks, WishTray } from '../features/Wishes'
import { useProject, useStore, useUi } from '../model/store'
import { OTHER, isMine, wantOf, wishesOf } from '../model/wishes'
import { useIsPhone } from '../ui/kit'
import { sayRoom } from '../ui/room'
import { lookForPapers, usePapers } from './papers'
import { answersInStep, inHand, inStep, leaveIt } from './proposing'
import { askFor, lookForRequests, useRequests } from './requests'

export default function Propose() {
  const p = useProject()
  const ui = useUi()
  const past = useStore((s) => s.past.length)
  const { setUi, undo, select } = useStore.getState()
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

  const was = ui.wishFor ? list?.find((r) => r.id === ui.wishFor) : undefined
  // one in their own words with none in it yet is not a thing to send
  const mine = useMemo(() => wishesOf(p).filter((w) => isMine(p, w, ui.wishFor) && (w.kind !== OTHER || !!w.words?.trim())), [p, ui.wishFor])
  const adding = ui.tool === 'wish'
  const busy = adding || mine.length > 0 || !!was || past > 0
  const send = () => {
    setUi({ tool: 'select' })
    select(null)
    askFor({ kind: 'work', copy: p.id, wants: mine.map((w) => wantOf(p, w)), ...(was ? { was } : {}) })
  }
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
      {tool('Undo', <Undo2 size={19} />, undo, { off: !past, tour: 'undo' })}
      {was &&
        tool('Cancel', <X size={19} />, () => leaveIt(list), { title: 'Leave it as you sent it' })}
      {tool(was ? 'Save' : mine.length ? `Send ${mine.length}` : 'Send', <ArrowRight size={19} />, send, { off: !mine.length, tour: 'propose-send', title: was ? 'Save what you have changed' : 'Send what you have shown', cls: mine.length ? 'wish-send' : '' })}
    </>
  ) : (
    tool('Propose work', <HandHelping size={19} />, () => setUi(inHand()), { tour: 'propose', title: 'Show where you would like a socket, a light, or anything else' })
  )
  return (
    <>
      <div ref={ref} className={`float toolbar dock wish-dock ${phone ? 'dk-bar' : 'dk-side'} ${busy ? 'dk-grouped' : 'dk-shut'}`} data-tour="wish-dock">
        {phone && busy ? <div className="dock-tabs">{row}</div> : busy ? <div className="dock-col one">{row}</div> : row}
      </div>
      {adding && <WishTray says={mine.length ? `${mine.length} not sent yet` : 'Nothing is sent until you press Send'} />}
    </>
  )
}
