// What a customer has in place of an electrician's tools: one button, to show what they would like where they would like it.
// Pressed, it brings up a tray of the things people ask for. Each one tapped into place stands on their build in a colour of
// its own until it is sent, and nothing about the drawing itself is changed by it.

import { ArrowRight, HandHelping, LayoutGrid, MessageSquareText, MousePointer2, Undo2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { kindName, pointKind } from '../model/catalog'
import { placeHint } from '../model/place'
import { dropBlankWish } from '../model/placing'
import { useProject, useStore, useUi } from '../model/store'
import { OTHER, WISH_GARDEN, WISH_KINDS, WISH_COLOR, isMine, wantOf, wishesOf } from '../model/wishes'
import { KindIcon } from '../plan/symbols'
import { useIsPhone } from '../ui/kit'
import { sayRoom } from '../ui/room'
import { inHand, inStep, leaveIt } from './proposing'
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

  // one in their own words that was left with none in it goes, once it is left
  const held = ui.selection?.t === 'wish' ? ui.selection.id : undefined
  useEffect(() => {
    for (const w of useStore.getState().project?.wishes ?? []) if (w.id !== held) dropBlankWish(w.id)
  }, [held, p.id])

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
      {adding && <Tray count={mine.length} />}
    </>
  )
}

/** The things people ask for, and a way to say anything that is not among them. */
function Tray({ count }: { count: number }) {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const outside = !!p.buildings.find((b) => b.id === ui.buildingId)?.grounds
  const onWall = ui.mode === '2d' && !outside && ui.face === 'wall'
  const usual = outside ? WISH_GARDEN : WISH_KINDS
  // one chosen from all of them is kept in sight at the front
  const list = [...(ui.placeKind !== OTHER && !usual.includes(ui.placeKind) ? [ui.placeKind] : []), ...usual].filter((k) => !onWall || pointKind(k).mount === 'wall')
  const own = ui.placeKind === OTHER
  const hold = (kind: string) => setUi({ placeKind: kind, placeH: undefined, selection: null })
  useEffect(() => {
    document.body.classList.add('tray-open')
    return () => document.body.classList.remove('tray-open')
  }, [])
  return (
    <div className="float tray wish-tray" role="toolbar" aria-label="What you would like">
      {ui.mode !== '2d' && <div className="tray-hint">{placeHint(ui.placeKind, true, outside)}</div>}
      <div
        className="tray-items"
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        <button className={`tray-item ${own ? 'on' : ''}`} aria-pressed={own} onClick={() => hold(OTHER)} title="Anything at all, in your own words" data-tour="wish-own">
          <MessageSquareText size={24} style={{ margin: '3px 0' }} />
          Something else
        </button>
        <span className="tray-sep" />
        {list.map((k) => (
          <button key={k} className={`tray-item ${ui.placeKind === k ? 'on' : ''}`} aria-pressed={ui.placeKind === k} onClick={() => hold(k)} title={pointKind(k).label} data-kind={k}>
            <KindIcon kind={k} color={ui.placeKind === k ? WISH_COLOR : 'var(--text)'} size={30} />
            {kindName(k)}
          </button>
        ))}
        <div className="tray-all">
          <button className="tray-item" onClick={() => setUi({ panel: 'palette' })} title="Everything there is">
            <LayoutGrid size={24} style={{ margin: '3px 0' }} />
            All items
          </button>
        </div>
      </div>
      <div className="tray-foot">
        <div className="tray-status">{count ? `${count} not sent yet` : 'Nothing is sent until you press Send'}</div>
        <button className="btn sm" style={{ flex: '0 0 auto' }} onClick={() => setUi({ tool: 'select' })}>
          Done
        </button>
      </div>
    </div>
  )
}
