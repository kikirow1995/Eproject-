// A conservatory, from choosing one to altering it once it is up: what comes with the tool that puts one against a wall, and what is said
// about it in the panel of the room that it is from then on.

import { levelWalls, v } from '../geom/geom'
import { standing, type Drawn } from '../geom/standing'
import { addConservatory, builtOver, CONSERVATORIES, conservatoryOf, coverRoof, DOORS_OUT, endsOf, GLASS_ROOFS, LOW_WALLS, makeSolid, reshape, restyle, setDoors, turnToGlass, USUAL, type Conservatory } from '../model/conservatory'
import { colour } from '../model/fields'
import { addLevel, addRoom, findRoom, newProject } from '../model/ops'
import { wanted } from '../model/putup'
import { useProject, useStore, useUi } from '../model/store'
import type { Building, ID, Level, Project, Room, WallMake } from '../model/types'
import { Select } from '../ui/kit'
import { BIG, BIG_WALL, Size } from '../ui/size'
import { Paint } from './Openings'
import { StepBy } from './Roof'
import './conservatory.css'

export const ConservatoryIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 10.5 12 4l9 6.5V20H3z" />
    <path d="M3 10.5h18M9 10.5V20M15 10.5V20M12 4v6.5" strokeWidth={1.5} />
  </svg>
)

// ───────────────────────── Pictures ─────────────────────────

/** Any of what goes up on a building, drawn in flat shapes. */
export function Standing({ shapes, box, size, label }: { shapes: Drawn[]; box: { x: number; y: number; w: number; h: number }; size: [number, number]; label?: string }) {
  const [w, h] = size
  const k = Math.min(w / box.w, h / box.h) * 0.94
  const [x0, y0] = [box.x - (w / k - box.w) / 2, box.y - (h / k - box.h) / 2]
  return (
    <svg className="standing" width={w} height={h} viewBox={`${x0} ${y0} ${w / k} ${h / k}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {shapes.map((s, i) => {
        const points = s.pts.map((q) => `${q.x},${q.y}`).join(' ')
        return s.bar ? <polyline key={i} className={`st-${s.tone} bar`} points={points} style={s.hue ? { stroke: s.hue } : undefined} /> : <polygon key={i} className={`st-${s.tone}`} points={points} style={s.hue ? { fill: s.hue, stroke: `color-mix(in srgb, ${s.hue} 78%, #000)` } : undefined} />
      })}
    </svg>
  )
}

/** A conservatory as it will be, up against a bit of a house. */
function drawnOf(o: Conservatory) {
  const p = newProject('')
  const b = p.buildings[0]
  addLevel(p, b.id, '')
  const [x0, x1] = [-o.width / 2 - 0.5, o.width / 2 + 0.5]
  for (const l of b.levels) addRoom(p, b.id, l.id, [v(x0, -1.5), v(x1, -1.5), v(x1, 0), v(x0, 0)], 'other')
  const r = addConservatory(p, { buildingId: b.id, levelId: b.levels[0].id, at: v(0, 0.2) }, o)
  if (typeof r === 'string') return undefined
  const wall = levelWalls(b.levels[0]).find((w) => w.faced)
  return standing(b, b.levels[0], new Set([r.id]), { from: v(x0, wall ? 0.11 : 0), to: v(x1, wall ? 0.11 : 0), high: 3.5 })
}

/** Those that have been drawn already: there are only so many ways to choose one, and they are asked for each time that the tool is taken up. */
const drawn = new Map<string, ReturnType<typeof drawnOf>>()

export function ConservatoryPicture({ of, size }: { of: Conservatory; size: [number, number] }) {
  const { style, width, depth, dwarf, top, doors, roof } = of
  const tone = colour(of.colour)
  const key = [style, width, depth, dwarf, top, doors, roof, tone].join()
  if (!drawn.has(key)) {
    if (drawn.size > 60) drawn.clear()
    drawn.set(key, drawnOf({ style, width, depth, dwarf, top, doors, roof, ...(tone && { colour: tone }) }))
  }
  const made = drawn.get(key)
  return made ? <Standing {...made} size={size} /> : null
}

// ───────────────────────── The tool ─────────────────────────

const metres = (n: number) => `${Number(n.toFixed(2))} m`
const sizes = (from: number, to: number, step: number, now: number) => {
  const all = Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => Math.round((from + i * step) * 100) / 100)
  return all.includes(now) ? all : [...all, now].sort((a, b) => a - b)
}

/** The four of them to pick from. */
function Styles({ value, onChange, size, of, wide }: { value: Conservatory['style']; onChange: (s: Conservatory['style']) => void; size: [number, number]; of: Conservatory; wide?: boolean }) {
  return (
    <div className={`cons-styles ${wide ? 'wide' : ''}`} role="radiogroup" aria-label="Style of conservatory">
      {CONSERVATORIES.map((s) => (
        <button key={s.id} type="button" role="radio" aria-checked={value === s.id} className={`cons-style ${value === s.id ? 'on' : ''}`} title={s.sub} onClick={() => onChange(s.id)}>
          <ConservatoryPicture of={{ ...USUAL, dwarf: of.dwarf, roof: of.roof, doors: of.doors, style: s.id }} size={size} />
          <span>{s.label}</span>
        </button>
      ))}
    </div>
  )
}

/** What there is to choose about the next one, along the foot of the drawing. */
export function ConservatoryBar() {
  const ui = useUi()
  const o: Conservatory = { ...USUAL, ...ui.conservatory }
  const set = (x: Partial<Conservatory>) => useStore.getState().setUi({ conservatory: { ...wanted(), ...x } })
  return (
    <>
      <Styles value={o.style} onChange={(style) => set({ style })} size={[58, 40]} of={o} />
      <select className="input cons-pick" value={o.width} onChange={(e) => set({ width: Number(e.target.value) })} aria-label="How wide it is, along the wall">
        {sizes(2, 8, 0.5, o.width).map((n) => (
          <option key={n} value={n}>
            {metres(n)} wide
          </option>
        ))}
      </select>
      <select className="input cons-pick" value={o.depth} onChange={(e) => set({ depth: Number(e.target.value) })} aria-label="How far it comes out from the wall">
        {sizes(1.5, 6, 0.5, o.depth).map((n) => (
          <option key={n} value={n}>
            {metres(n)} out
          </option>
        ))}
      </select>
      <select className="input cons-pick" value={o.dwarf} onChange={(e) => set({ dwarf: Number(e.target.value) })} aria-label="The wall under the glass">
        {LOW_WALLS.map((x) => (
          <option key={x.value} value={x.value}>
            {x.label}
          </option>
        ))}
      </select>
      <select className="input cons-pick" value={o.doors} onChange={(e) => set({ doors: e.target.value as Conservatory['doors'] })} aria-label="The doors out of it">
        {DOORS_OUT.map((x) => (
          <option key={x.id} value={x.id}>
            {x.label}
          </option>
        ))}
      </select>
      <select className="input cons-pick" value={o.roof} onChange={(e) => set({ roof: e.target.value as Conservatory['roof'] })} aria-label="The roof">
        {GLASS_ROOFS.map((x) => (
          <option key={x.id} value={x.id}>
            {x.label} roof
          </option>
        ))}
      </select>
    </>
  )
}

// ───────────────────────── One that is there ─────────────────────────

/** Whether a room is one that somebody would have in glass, and has not. */
const couldBe = (r: Room) => !r.make && !r.open && r.source !== 'zone' && (r.type === 'conservatory' || /conservator|orangery|sun ?(room|lounge)|garden room/i.test(r.name))

/** A room of glass, in the panel of the room: what style it is and how big, what it is made of, and the way back to a room of brick. And for a conservatory that was only ever drawn as a room, the way to have it in glass. */
export function ConservatoryPanel({ id }: { id: ID }) {
  const p = useProject()
  const f = findRoom(p, id)
  if (!f || (!f.r.make && !couldBe(f.r))) return null
  const change = (fn: (d: Project, b: Building, l: Level, r: Room) => void, key?: string) =>
    useStore.getState().mutate((d) => {
      const x = findRoom(d, id)
      if (x) fn(d, x.b, x.l, x.r)
    }, key)
  const { r, l, b } = f
  if (!r.make)
    return (
      <div className="cons-offer">
        <ConservatoryPicture of={USUAL} size={[74, 52]} />
        <span className="tiny muted">Its walls are solid.</span>
        <button className="btn sm" onClick={() => change((d, b, l, r) => turnToGlass(d, b, l, r))}>
          Make it glass
        </button>
      </div>
    )
  const o = conservatoryOf(l, r)
  const roofed = !!r.roof && !builtOver(b, l, r)
  // the shape of a space between walls that were drawn one by one is theirs, and one that somebody has given a shape of its own has the sizes of any room
  const own = !!endsOf(l, r)
  const kind = r.roof?.kind
  const slope = (by: number) => change((_, _b, _l, r) => void (r.roof && (r.roof.pitch = Math.max(5, Math.min(60, Math.round(r.roof.pitch / 5) * 5 + by)))), `cp${id}`)
  return (
    <div className="cons-panel">
      {own && roofed && <Styles wide value={o.style} of={o} size={[62, 44]} onChange={(style) => change((d, b, l, r) => restyle(d, b, l, r, style))} />}
      <div className="grid c2">
        {own && <Size label="Width" value={o.width} min={1.2} big={BIG_WALL} hint="Along the house" onChange={(width, n) => change((d, b, l, r) => reshape(d, b, l, r, { width }), `cw${id}:${n}`)} />}
        {own && <Size label="Depth" value={o.depth} min={0.8} big={BIG_WALL} hint="Out from the house" onChange={(depth, n) => change((d, b, l, r) => reshape(d, b, l, r, { depth }), `cd${id}:${n}`)} />}
        <Select
          label="Low wall"
          value={o.dwarf}
          onChange={(dwarf) =>
            change((_, _b, _l, r) => {
              if (!r.make) return
              if (dwarf > 0) r.make.dwarf = dwarf
              else delete r.make.dwarf
            })
          }
          options={[...new Set([...LOW_WALLS.map((x) => x.value), o.dwarf])].sort((x, y) => x - y).map((value) => ({ value, label: value ? `${Math.round(value * 1000)} mm` : 'None' }))}
        />
        <Size
          label="Glass up to"
          value={o.top}
          min={o.dwarf + 0.3}
          big={BIG}
          hint={roofed ? 'Where the roof starts' : undefined}
          onChange={(tall, n) =>
            change((_, _b, l, r) => {
              if (!r.make) return
              r.make.tall = Math.min(tall, l.height + 3)
            }, `ct${id}:${n}`)
          }
        />
        <Select label="Doors out" value={o.doors} onChange={(to) => change((d, b, l, r) => setDoors(d, b, l, r, to))} options={DOORS_OUT.map((x) => ({ value: x.id, label: x.label }))} />
        {roofed && <Select label="Roof" value={o.roof} onChange={(to) => change((_, _b, _l, r) => coverRoof(r, to))} options={GLASS_ROOFS.map((x) => ({ value: x.id, label: x.label }))} />}
      </div>
      {own && roofed && kind !== 'flat' && <StepBy label="Slope of the roof" text={`${Math.round(r.roof!.pitch)}°`} less={r.roof!.pitch > 5} more={r.roof!.pitch < 60} onLess={() => slope(-5)} onMore={() => slope(5)} />}
      <Paint
        label="Frames"
        usual="White"
        value={colour(o.colour)}
        onChange={(hex) =>
          change((_, _b, _l, r) => {
            if (!r.make) return
            if (hex) r.make.colour = hex
            else delete r.make.colour
          }, `cc${id}`)
        }
      />
      <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => change((_, _b, l, r) => makeSolid(l, r))}>
        Make its walls solid
      </button>
    </div>
  )
}

// ───────────────────────── One wall of glass ─────────────────────────

const LOW = 0.6
/** What a wall that is drawn by itself is made of: solid, or glass from the floor up or on a low wall. */
export function MadeOf({ value, onChange, bar }: { value: WallMake | undefined; onChange: (m: WallMake | undefined) => void; bar?: boolean }) {
  const now = !value ? 'solid' : value.dwarf ? 'low' : 'glass'
  const pick = (to: string) => {
    const { dwarf: _, ...rest } = value ?? { glass: true as const }
    if (to !== now) onChange(to === 'solid' ? undefined : to === 'low' ? { ...rest, dwarf: LOW } : rest)
  }
  const options = [
    { value: 'solid', label: 'Solid' },
    { value: 'glass', label: 'Glass' },
    { value: 'low', label: 'Glass on a low wall' },
  ]
  if (!bar) return <Select label="Made of" value={now} onChange={pick} options={options} />
  return (
    <select className="input cons-pick" value={now} onChange={(e) => pick(e.target.value)} aria-label="What the wall is made of">
      {options.map((x) => (
        <option key={x.value} value={x.value}>
          {x.label}
        </option>
      ))}
    </select>
  )
}
