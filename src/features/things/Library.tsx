// The library, on a page of its own: all the furniture and equipment, the finishes and the pieces of a building that there are to choose
// from, with a picture of each, what somebody has made of their own among them, and what everybody has been given. What there is to know of
// one of them, and all that can be done with it, is on the page that it opens (ThingPage.tsx).

import { ChevronRight, CloudUpload, Hourglass, Inbox, Sparkles, UsersRound, X } from 'lucide-react'
import { useDeferredValue, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAccount } from '../../account/state'
import { openAi, useAi, useAsk } from '../../ai/state'
import { SHELVES, thingsIn, type LibKind, type LibThing } from '../../model/library'
import { useEverybodys, useMade, useMine, type Asked, type Stand } from '../../model/made'
import { groupsFirst, howUsual } from '../../model/roomthings'
import { useStore } from '../../model/store'
import { USES } from '../../model/surfaces'
import { findThings } from '../../model/thingsearch'
import { FindBox, Pick } from '../../ui/Arrange'
import { Empty, PHONE, SIDEWAYS, useScreen } from '../../ui/kit'
import '../things.css'
import { useShelf } from '../useShelf'
import './library.css'
import { MAKING, useMaking } from './making'
import { MakeOwn } from './MakeOwn'
import { Small } from './Pics'
import { toThing, useLook, useShown, whoMade, type Whose } from './shown'
import { ThingPage } from './ThingPage'

export function ThingsScreen() {
  const id = useStore((s) => s.ui.thingId)
  const making = useMaking((s) => !!s.now)
  if (id === MAKING && making) return <MakeOwn />
  return id && id !== MAKING ? <ThingPage key={id} id={id} /> : <Shelves />
}

// ───────────────────────── What there is ─────────────────────────

/** The pieces of a building under their headings: the biggest first, and then all that goes in a wall. */
const PARTS_FIRST = ['Conservatories', 'Porches and bays', 'Extensions and carports', 'Outbuildings', 'Front doors', 'Back and patio doors', 'Inside doors', 'Windows', 'Garage doors', 'Shops and units']
const at = (list: readonly string[], x: string) => ((i) => (i < 0 ? list.length : i))(list.indexOf(x))

/** Those of one shelf under their headings, in the order that they are most likely to be wanted in. */
function grouped(list: readonly LibThing[], kind: LibKind): Section[] {
  const by = new Map<string, LibThing[]>()
  for (const t of list) by.set(t.group, [...(by.get(t.group) ?? []), t])
  const usual = howUsual(true)
  const use = (g: string) => {
    const spec = by.get(g)![0].spec
    return spec.t === 'texture' ? USES.findIndex((u) => u.id === spec.use[0]) : 0
  }
  const rank = kind === 'texture' ? use : kind === 'part' ? (g: string) => at(PARTS_FIRST, g) : (g: string) => at(groupsFirst('domestic'), g)
  if (kind === 'item' || kind === 'asset') for (const all of by.values()) all.sort((a, b) => (usual.get(a.id) ?? 99) - (usual.get(b.id) ?? 99))
  return [...by].map(([name, all]) => ({ name, list: all })).sort((a, b) => rank(a.name) - rank(b.name))
}

interface Section {
  name: string
  list: readonly LibThing[]
  /** There are more of them than are shown under this heading, and this goes to all of them. */
  all?: () => void
}
/** So many of their own are at the top of a shelf: those that were made or changed last. */
const OWN = 12

// ───────────────────────── The shelves ─────────────────────────

function Shelves() {
  const { shelf, whose, typed } = useShown()
  const set = useShown.setState
  const small = useScreen(`${PHONE}, ${SIDEWAYS}`)
  const all = useShelf()
  const own = thingsIn(useMine())
  const given = thingsIn(useEverybodys())
  const asked = useMade((s) => s.asked)
  const creator = useAccount((s) => s.me?.role === 'creator')
  const accounts = useMade((s) => !!s.ways)
  const ask = useAsk()
  const making = useMaking((s) => s.now)
  const found = useDeferredValue(typed.trim())
  useLook()

  const lists = useMemo(() => {
    const theirs = new Set(own.map((t) => t.id))
    const rest = [...all.values()].filter((t) => !theirs.has(t.id))
    return { all: [...own, ...rest], rest, mine: own, everybody: given }
  }, [all, own, given])
  const looking = whose === 'asked'
  const from = looking ? lists.all : lists[whose]
  const hits = useMemo(() => (found ? findThings(from, found) : undefined), [from, found])
  const sections = useMemo<Section[]>(() => {
    const on = (list: readonly LibThing[], kind: LibKind) => list.filter((t) => t.kind === kind)
    if (hits) return [...SHELVES].sort((a, b) => Number(b.id === shelf) - Number(a.id === shelf)).map((s) => ({ name: s.label, list: on(hits, s.id) })).filter((s) => s.list.length)
    if (whose !== 'all') return grouped(on(from, shelf), shelf)
    const mine = on(lists.mine, shelf)
    return [...(mine.length ? [{ name: 'Mine', list: mine.slice(0, OWN), ...(mine.length > OWN ? { all: () => set({ whose: 'mine', top: 0 }) } : {}) }] : []), ...grouped(on(lists.rest, shelf), shelf)]
  }, [hits, from, lists, shelf, whose, set])

  const n = (list: readonly LibThing[]) => (hits ? list.length : list.filter((t) => t.kind === shelf).length)
  const which: { id: Whose; label: string; n?: number }[] = [
    { id: 'all', label: 'All' },
    { id: 'mine', label: 'Mine', n: n(lists.mine) },
    ...(accounts && (given.length || whose === 'everybody') ? [{ id: 'everybody' as const, label: 'Everybody’s', n: n(given) }] : []),
    ...(creator ? [{ id: 'asked' as const, label: 'To look at', n: asked?.length ?? 0 }] : []),
  ]
  const have = () => {
    if (!useAi.getState().draft.words && !useAi.getState().busy) useAi.setState((s) => ({ draft: { ...s.draft, words: 'Make me ' } }))
    openAi()
  }
  const goTo = useRef<(name: string) => void>(undefined)
  const [here, setHere] = useState('')

  return (
    <>
      <div className="topbar lib-top">
        <div className="title">Library</div>
        <FindBox value={typed} onChange={(v) => set({ typed: v, top: 0, ...(looking ? { whose: 'all' } : {}) })} placeholder="Find" label="Find something in the library" mark="library-find" />
        {ask && (
          <button className="btn sm" onClick={have} title="Have the AI make one" aria-label="Have the AI make one">
            <Sparkles size={16} /> <span className="desk-only">Have one made</span>
          </button>
        )}
      </div>
      <div className="lib-bar">
        <div className="seg" role="group" aria-label="What sort">
          {SHELVES.map((s) => {
            const some = hits?.filter((t) => t.kind === s.id).length
            return (
              <button key={s.id} className={s.id === shelf && !looking ? 'on' : ''} aria-pressed={s.id === shelf && !looking} onClick={() => set({ shelf: s.id, top: 0, ...(looking ? { whose: 'all' } : {}) })} data-tour={`library-${s.id}`}>
                {s.label}
                {some !== undefined && <small>{some}</small>}
              </button>
            )
          })}
        </div>
        <div className="lib-which" role="group" aria-label="Whose">
          {which.map((c) => (
            <button key={c.id} className={`find-chip ${whose === c.id ? 'on' : ''}`} aria-pressed={whose === c.id} onClick={() => set({ whose: c.id, top: 0 })} data-tour={`library-${c.id}`}>
              {c.label} {c.n !== undefined && <b>{c.n}</b>}
            </button>
          ))}
        </div>
        {!hits && !looking && sections.length > 1 && <Pick label="Group" value={here || sections[0].name} onChange={(v) => goTo.current?.(v)} options={sections.map((s) => ({ value: s.name, label: s.name }))} />}
      </div>
      {making && (
        <button className="lib-on" onClick={() => useStore.getState().setUi({ thingId: MAKING })}>
          <span className="ellipsis">Carry on with {making.name.trim() || 'what you were making'}</span>
          <ChevronRight size={16} />
        </button>
      )}
      {looking ? (
        <ToLookAt asked={asked ?? []} />
      ) : (
        <Tiles key={`${shelf} ${whose}`} sections={sections} every={found} small={small} goTo={goTo} onHere={setHere}>
          {!all.size ? (
            'Fetching the library. It is only fetched once.'
          ) : hits ? (
            'Nothing is called that. Try another word for it.'
          ) : whose === 'mine' ? (
            <Empty icon={<Inbox size={26} />} title="Nothing of your own here yet" text={`Open anything in the library, and make one like it in another size, other colours or another name.${ask ? ' Or have the AI make one, from a few words or a photo.' : ''}`} />
          ) : (
            'Nothing here yet.'
          )}
        </Tiles>
      )}
    </>
  )
}

// ───────────────────────── The pictures ─────────────────────────

const GAP = 8
const HEAD = 36
/** How wide one is at the least, how tall it is, and its picture. */
const BIG = { least: 132, tall: 150, pic: 100 }
const LITTLE = { least: 100, tall: 116, pic: 72 }

interface Line {
  y: number
  h: number
  of: Section
  row?: readonly LibThing[]
}

/** All of them, under their headings. Only the lines that can be seen are there: there are some thousands of things. */
function Tiles({ sections, every, small, goTo, onHere, children }: { sections: readonly Section[]; every: string; small: boolean; goTo: React.RefObject<((name: string) => void) | undefined>; onHere: (name: string) => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [top, setTop] = useState(0)
  const { least, tall: TALL, pic } = small ? LITTLE : BIG
  useLayoutEffect(() => {
    const el = box.current!
    const tell = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    tell()
    const ro = new ResizeObserver(tell)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const wide = size.w - 24
  const across = Math.max(1, Math.floor((wide + GAP) / (least + GAP)))
  const { lines, tall } = useMemo(() => {
    const lines: Line[] = []
    let y = 0
    for (const of of sections) {
      lines.push({ y, h: HEAD, of })
      y += HEAD
      for (let i = 0; i < of.list.length; i += across) {
        lines.push({ y, h: TALL, of, row: of.list.slice(i, i + across) })
        y += TALL + GAP
      }
    }
    return { lines, tall: y }
  }, [sections, across, TALL])

  // where it had been pushed to when one of them was opened
  const put = useRef(false)
  useLayoutEffect(() => {
    if (put.current || !size.h || !lines.length) return
    put.current = true
    box.current!.scrollTop = useShown.getState().top
  }, [size.h, lines.length])
  const was = useRef(every)
  useEffect(() => {
    if (was.current === every) return
    was.current = every
    box.current!.scrollTop = 0
  }, [every])
  useImperativeHandle(
    goTo,
    () => (name: string) => {
      const l = lines.find((x) => x.of.name === name)
      if (l) box.current!.scrollTop = l.y
    },
    [lines],
  )
  const here = lines.findLast((l) => l.y <= top + HEAD)?.of.name ?? ''
  useEffect(() => onHere(here), [here, onHere])
  const seen = lines.filter((l) => l.y + l.h > top - TALL && l.y < top + size.h + TALL)
  return (
    <div
      className="lib-list"
      ref={box}
      onScroll={(e) => {
        setTop(e.currentTarget.scrollTop)
        if (put.current) useShown.setState({ top: e.currentTarget.scrollTop })
      }}
    >
      {lines.length ? (
        <div style={{ height: tall }}>
          {seen.map((l) =>
            l.row ? (
              <div key={`${l.of.name}:${l.y}`} className="lib-row" style={{ top: l.y, height: l.h, gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }}>
                {l.row.map((t) => (
                  <Tile key={t.id} t={t} pic={pic} />
                ))}
              </div>
            ) : (
              <div key={`${l.of.name}:`} className="lib-head" style={{ top: l.y, height: l.h }}>
                <h3 className="ellipsis">{l.of.name}</h3>
                {l.of.all && (
                  <button className="btn sm ghost" onClick={l.of.all}>
                    All of mine
                  </button>
                )}
              </div>
            ),
          )}
        </div>
      ) : (
        <div className="lib-none muted">{children}</div>
      )}
    </div>
  )
}

/** How one of their own stands, in a word, where there is something to be said of it. */
function standing(x: Stand | undefined): { icon: ReactNode; say: string; look?: string } | undefined {
  if (!x) return undefined
  if (x.why) return { icon: <CloudUpload size={13} />, say: 'not in your account', look: 'bad' }
  if (x.news) return x.state === 'no' ? { icon: <X size={13} />, say: 'has an answer', look: 'new' } : { icon: <UsersRound size={13} />, say: 'has an answer', look: 'new' }
  if (x.state === 'offered') return { icon: <Hourglass size={13} />, say: 'offered to everybody' }
  return x.everybody ? { icon: <UsersRound size={13} />, say: 'everybody has it' } : undefined
}

function Tile({ t, pic }: { t: LibThing; pic: number }) {
  const mark = standing(useMade((s) => s.stands.get(t.id)))
  return (
    <button className="lib-tile" onClick={() => toThing(t.id)} aria-label={`${t.name}${mark ? `, ${mark.say}` : ''}`} data-tour={`thing-${t.id}`}>
      <Small t={t} size={pic} />
      <span className="lib-name">{t.name}</span>
      {mark && (
        <i className={`lib-mark ${mark.look ?? ''}`} title={mark.say}>
          {mark.icon}
        </i>
      )}
    </button>
  )
}

// ───────────────────────── What everybody is to have ─────────────────────────

function ToLookAt({ asked }: { asked: readonly Asked[] }) {
  const ready = useShelf().size > 0
  return (
    <div className="page">
      <div className="page-inner lib-asked">
        {!asked.length && <Empty icon={<Inbox size={26} />} title="Nothing to look at" text="What people make and want everybody to have comes here. Nobody else has it before you say yes." />}
        {asked.map((x) => {
          const [t] = ready ? thingsIn([x.thing]) : []
          return (
            <button key={x.thing.id} className="lib-ask" onClick={() => toThing(x.thing.id)}>
              <span className="lib-ask-pic">{t && <Small t={t} size={72} />}</span>
              <span className="grow">
                <b className="two-lines">{x.thing.name}</b>
                <span className="small muted">
                  {SHELVES.find((s) => s.id === x.thing.kind)?.label} · {x.thing.group}
                </span>
                <span className="small muted">{whoMade(x)}</span>
                {x.before && <span className="small">Everybody has it as it was before</span>}
              </span>
              <ChevronRight size={18} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
