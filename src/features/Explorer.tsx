import { Building2, ChevronDown, ChevronRight, Footprints, LandPlot, Layers, Route, Search, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { roomForItem } from '../geom/geom'
import { ASSET_CATEGORY, ROOM_TYPE, pointKind } from '../model/catalog'
import { circuitRef } from '../model/ops'
import { ROAD_KIND, buildingCode, isLinked } from '../model/site'
import { useProject, useStore, useUi, type Target } from '../model/store'
import type { Asset, Board, Building, Level, Observation, Point, Project, Road, Room } from '../model/types'
import { KindIcon, OBS_COLOR } from '../plan/symbols'
import { Drawer, Seg } from '../ui/kit'

type Show = 'all' | 'elec' | 'assets' | 'issues'

interface RoomNode {
  room?: Room
  boards: Board[]
  points: Point[]
  assets: Asset[]
  obs: Observation[]
}

function indexLevel(p: Project, l: Level): RoomNode[] {
  const by = new Map<string, RoomNode>()
  const nodes: RoomNode[] = l.rooms.map((room) => {
    const n: RoomNode = { room, boards: [], points: [], assets: [], obs: [] }
    by.set(room.id, n)
    return n
  })
  const loose: RoomNode = { boards: [], points: [], assets: [], obs: [] }
  const slot = (it: { x: number; y: number; angle?: number }) => by.get(roomForItem(l, { x: it.x, y: it.y, angle: it.angle ?? 0 })?.id ?? '') ?? loose
  for (const b of p.boards) if (b.levelId === l.id) slot(b).boards.push(b)
  for (const pt of p.points) if (pt.levelId === l.id) slot(pt).points.push(pt)
  for (const a of p.assets) if (a.levelId === l.id) slot(a).assets.push(a)
  for (const o of p.observations) if (o.levelId === l.id && o.x !== undefined && o.y !== undefined) slot({ x: o.x, y: o.y }).obs.push(o)
  if (loose.boards.length + loose.points.length + loose.assets.length + loose.obs.length) nodes.push(loose)
  return nodes
}

const count = (n: RoomNode, show: Show) =>
  (show === 'all' || show === 'elec' ? n.boards.length + n.points.length : 0) + (show === 'all' || show === 'assets' ? n.assets.length : 0) + (show === 'all' || show === 'issues' ? n.obs.length : 0)

export function Explorer() {
  const p = useProject()
  const ui = useUi()
  const { setUi, goTo } = useStore.getState()
  const [q, setQ] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [open, setOpen] = useState<Record<string, boolean>>(() => ({ [ui.buildingId]: true, [ui.levelId]: true }))
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }))
  const tree = useMemo(() => p.buildings.map((b) => ({ b, levels: [...b.levels].sort((a, c) => a.elevation - c.elevation).map((l) => ({ l, rooms: indexLevel(p, l) })) })), [p])
  const selId = ui.selection && 'id' in ui.selection ? ui.selection.id : ui.target?.id

  const itemRows = (n: RoomNode, pad: number) => (
    <>
      {(show === 'all' || show === 'elec') &&
        n.boards.map((b) => <Row key={b.id} pad={pad} on={selId === b.id} icon={<span className="chip accent">DB</span>} name={b.name} sub={`${p.circuits.filter((c) => c.boardId === b.id).length} circuits`} target={{ t: 'board', id: b.id }} />)}
      {(show === 'all' || show === 'assets') &&
        n.assets
          // the record kept for a board or a lamp post is that item: under “everything” it is listed once, as the item
          .filter((a) => show === 'assets' || !isLinked(a))
          .map((a) => (
            <Row
              key={a.id}
              pad={pad}
              on={selId === a.id || selId === a.pointId || selId === a.boardId}
              icon={<span className="dot" style={{ background: ASSET_CATEGORY[a.category]?.color, width: 12, height: 12, borderRadius: 3 }} />}
              name={a.name}
              sub={[a.tag, ASSET_CATEGORY[a.category]?.label].filter(Boolean).join(' · ')}
              target={a.pointId ? { t: 'point', id: a.pointId } : a.boardId ? { t: 'board', id: a.boardId } : { t: 'asset', id: a.id }}
            />
          ))}
      {(show === 'all' || show === 'elec') &&
        n.points.map((pt) => {
          const c = p.circuits.find((x) => x.id === pt.circuitId)
          return (
            <Row
              key={pt.id}
              pad={pad}
              on={selId === pt.id}
              icon={<KindIcon kind={pt.kind} color={c?.color ?? 'var(--muted)'} size={20} />}
              name={pt.label || pointKind(pt.kind).label}
              sub={c ? `${circuitRef(p, c)}. ${c.name}` : 'not wired'}
              target={{ t: 'point', id: pt.id }}
            />
          )
        })}
      {(show === 'all' || show === 'issues') &&
        n.obs.map((o) => (
          <Row
            key={o.id}
            pad={pad}
            on={selId === o.id}
            icon={
              <span className="chip" style={{ background: OBS_COLOR[o.code], color: '#111' }}>
                {o.code === 'NOTE' ? 'i' : o.code}
              </span>
            }
            name={o.text || 'Observation'}
            sub={o.where}
            target={{ t: 'obs', id: o.id }}
          />
        ))}
    </>
  )

  // ── search ──
  const results = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return null
    const out: ReactNode[] = []
    const hit = (...parts: (string | undefined)[]) => parts.some((x) => x && x.toLowerCase().includes(s))
    const where = (b: Building, l: Level, room?: Room) => [room?.name, l.name, p.buildings.length > 1 ? b.name : ''].filter(Boolean).join(' · ')
    for (const r of p.roads ?? []) if (hit(r.name, r.code, ROAD_KIND[r.kind].label)) out.push(<RoadRow key={r.id} r={r} pad={0} />)
    for (const { b, levels } of tree) {
      if (hit(b.name, p.kind === 'site' ? buildingCode(p, b) : undefined)) out.push(<Row key={b.id} pad={0} icon={<Building2 size={16} />} name={b.name} sub="Building" target={{ t: 'building', id: b.id }} />)
      for (const { l, rooms } of levels) {
        for (const st of l.stairs ?? [])
          if (hit(st.name, 'stairs', 'staircase')) out.push(<Row key={st.id} pad={0} icon={<Footprints size={16} />} name={st.name} sub={where(b, l)} target={{ t: 'stair', id: st.id }} />)
        for (const n of rooms) {
          if (n.room && hit(n.room.name, ROOM_TYPE[n.room.type]?.label))
            out.push(<Row key={n.room.id} pad={0} icon={<span className="swatch" style={{ background: ROOM_TYPE[n.room.type]?.color }} />} name={n.room.name} sub={where(b, l)} target={{ t: 'room', id: n.room.id }} />)
          for (const bd of n.boards) if (hit(bd.name, bd.make)) out.push(<Row key={bd.id} pad={0} icon={<span className="chip accent">DB</span>} name={bd.name} sub={where(b, l, n.room)} target={{ t: 'board', id: bd.id }} />)
          for (const a of n.assets)
            if (hit(a.name, a.tag, a.make, a.model, a.serial, ASSET_CATEGORY[a.category]?.label))
              out.push(<Row key={a.id} pad={0} icon={<span className="chip blue">{a.tag || 'A'}</span>} name={a.name} sub={where(b, l, n.room)} target={{ t: 'asset', id: a.id }} />)
          for (const pt of n.points) {
            const c = p.circuits.find((x) => x.id === pt.circuitId)
            if (hit(pt.label, pointKind(pt.kind).label, c?.name, pt.notes))
              out.push(
                <Row
                  key={pt.id}
                  pad={0}
                  icon={<KindIcon kind={pt.kind} color={c?.color ?? 'var(--muted)'} size={20} />}
                  name={pt.label || pointKind(pt.kind).label}
                  sub={[c?.name, where(b, l, n.room)].filter(Boolean).join(' · ')}
                  target={{ t: 'point', id: pt.id }}
                />,
              )
          }
          for (const o of n.obs)
            if (hit(o.text, o.where, o.code))
              out.push(
                <Row
                  key={o.id}
                  pad={0}
                  icon={
                    <span className="chip" style={{ background: OBS_COLOR[o.code], color: '#111' }}>
                      {o.code}
                    </span>
                  }
                  name={o.text || 'Observation'}
                  sub={where(b, l, n.room)}
                  target={{ t: 'obs', id: o.id }}
                />,
              )
        }
      }
    }
    return out
  }, [q, tree, p])

  return (
    <Drawer
      title="Site menu"
      onClose={() => setUi({ explorer: false })}
      head={
        <div className="col gap4" style={{ padding: '0 12px 10px', borderBottom: '1px solid var(--line)' }}>
          <div className="with-unit" style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--faint)' }} />
            <input className="input" style={{ paddingLeft: 32, width: '100%' }} placeholder="Find a room, socket, asset, circuit…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the site" />
            {q && (
              <button className="icon-btn sm" style={{ position: 'absolute', right: 3, top: 3 }} onClick={() => setQ('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>
          {!q && (
            <Seg<Show>
              value={show}
              onChange={setShow}
              options={[
                { value: 'all', label: 'Everything' },
                { value: 'elec', label: 'Electrical' },
                { value: 'assets', label: 'Assets' },
                { value: 'issues', label: 'Issues' },
              ]}
            />
          )}
        </div>
      }
    >
      {results ? (
        results.length ? (
          <>
            <div className="tiny faint" style={{ padding: '2px 4px 6px' }}>
              {results.length} found — tap to show it on the plan, or the footprints to walk there.
            </div>
            {results}
          </>
        ) : (
          <div className="muted small" style={{ padding: 12 }}>
            Nothing matches “{q}”.
          </div>
        )
      ) : (
        <>
          <div className="tiny faint" style={{ padding: '2px 4px 8px' }}>
            Tap anything to show it on the plan. Tap the footprints to teleport there in 3D.
          </div>
          {tree.map(({ b, levels }) => (
            <div key={b.id}>
              <div className={`tree-row ${ui.buildingId === b.id ? '' : ''}`} onClick={() => toggle(b.id)}>
                <button className="tw" aria-label="Expand">
                  {open[b.id] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
                {b.grounds ? <LandPlot size={16} color="var(--accent)" /> : <Building2 size={16} color="var(--accent)" />}
                {p.kind === 'site' && <span className="code-chip">{buildingCode(p, b)}</span>}
                <div className="grow ellipsis bold">{b.name}</div>
                <Go target={{ t: 'building', id: b.id }} />
              </div>
              {/* out of doors there are no storeys or rooms: the roads, then everything standing on the site */}
              {open[b.id] && b.grounds && (
                <>
                  {show === 'all' && (p.roads ?? []).map((r) => <RoadRow key={r.id} r={r} pad={22} on={selId === r.id} />)}
                  {levels.flatMap(({ rooms }) => rooms).map((n, i) => (
                    <div key={i}>{itemRows(n, 22)}</div>
                  ))}
                  {!(p.roads ?? []).length && levels.every(({ rooms }) => rooms.every((n) => count(n, 'all') === 0)) && (
                    <div className="tiny faint" style={{ padding: '4px 0 6px 28px' }}>
                      Nothing out of doors yet — roads, lamp posts and feeder pillars go here.
                    </div>
                  )}
                </>
              )}
              {open[b.id] &&
                !b.grounds &&
                levels.map(({ l, rooms }) => (
                  <div key={l.id}>
                    <div
                      className={`tree-row ${ui.levelId === l.id ? 'on' : ''}`}
                      style={{ paddingLeft: 14 }}
                      onClick={() => {
                        setOpen((o) => ({ ...o, [l.id]: ui.levelId === l.id ? !o[l.id] : true }))
                        setUi({ buildingId: b.id, levelId: l.id })
                      }}
                    >
                      <button className="tw" aria-label="Expand">
                        {open[l.id] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                      </button>
                      <Layers size={15} />
                      <div className="grow ellipsis">{l.name}</div>
                      <span className="tiny faint">{rooms.filter((r) => r.room).length} spaces</span>
                    </div>
                    {open[l.id] &&
                      show === 'all' &&
                      (l.stairs ?? []).map((st) => (
                        <div key={st.id} className={`tree-row ${selId === st.id ? 'on' : ''}`} style={{ paddingLeft: 28 }} onClick={() => goTo({ t: 'stair', id: st.id })}>
                          <span className="tw" />
                          <Footprints size={15} color="var(--muted)" />
                          <div className="grow ellipsis">{st.name}</div>
                          <Go target={{ t: 'stair', id: st.id }} />
                        </div>
                      ))}
                    {open[l.id] &&
                      rooms.map((n) => {
                        const id = n.room?.id ?? `loose:${l.id}`
                        const c = count(n, show)
                        if (!n.room && c === 0) return null
                        if (show !== 'all' && c === 0) return null
                        return (
                          <div key={id}>
                            <div className={`tree-row ${selId === id ? 'on' : ''}`} style={{ paddingLeft: 28 }} onClick={() => (c ? toggle(id) : n.room && goTo({ t: 'room', id: n.room.id }))}>
                              <button className="tw" aria-label="Expand" style={{ visibility: c ? 'visible' : 'hidden' }}>
                                {open[id] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                              </button>
                              <span className="swatch" style={{ background: n.room ? ROOM_TYPE[n.room.type]?.color : 'var(--line-2)' }} />
                              <div className="grow ellipsis">{n.room?.name ?? 'Not in a room'}</div>
                              {c > 0 && <span className="chip">{c}</span>}
                              {n.room && <Go target={{ t: 'room', id: n.room.id }} />}
                            </div>
                            {open[id] && itemRows(n, 50)}
                          </div>
                        )
                      })}
                    {open[l.id] && rooms.length === 0 && (l.stairs ?? []).length === 0 && (
                      <div className="tiny faint" style={{ padding: '4px 0 6px 52px' }}>
                        Nothing drawn on this level yet.
                      </div>
                    )}
                  </div>
                ))}
            </div>
          ))}
        </>
      )}
    </Drawer>
  )
}

function Go({ target }: { target: Target }) {
  return (
    <button
      className="icon-btn sm go"
      title="Teleport here in 3D"
      aria-label="Teleport here in 3D"
      onClick={(e) => {
        e.stopPropagation()
        useStore.getState().goTo(target, true)
      }}
    >
      <Footprints size={15} />
    </button>
  )
}

/** A road, path or yard: tapping it shows it on the plan of the grounds. */
function RoadRow({ r, pad, on }: { r: Road; pad: number; on?: boolean }) {
  const show = () => {
    const s = useStore.getState()
    const g = s.project?.buildings.find((b) => b.grounds)
    if (!g || !r.pts.length) return
    const mid = { x: r.pts.reduce((a, q) => a + q.x, 0) / r.pts.length - g.origin.x, y: r.pts.reduce((a, q) => a + q.y, 0) / r.pts.length - g.origin.y }
    s.setUi({ tab: 'model', mode: '2d', tool: 'select', buildingId: g.id, levelId: g.levels[0].id, selection: { t: 'road', id: r.id }, focus: { p: mid, nonce: Date.now() }, explorer: false })
  }
  return (
    <div className={`tree-row ${on ? 'on' : ''}`} style={{ paddingLeft: pad + 6 }} onClick={show}>
      <Route size={16} color="var(--muted)" />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="ellipsis small">{r.name}</div>
        <div className="ellipsis tiny muted">{[r.code, ROAD_KIND[r.kind].label].filter(Boolean).join(' · ')}</div>
      </div>
    </div>
  )
}

function Row(props: { pad: number; icon: ReactNode; name: string; sub?: string; target: Target; on?: boolean }) {
  return (
    <div className={`tree-row ${props.on ? 'on' : ''}`} style={{ paddingLeft: props.pad + 6 }} onClick={() => useStore.getState().goTo(props.target)}>
      {props.icon}
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="ellipsis small">{props.name}</div>
        {props.sub && <div className="ellipsis tiny muted">{props.sub}</div>}
      </div>
      <Go target={props.target} />
    </div>
  )
}
