// Doors, windows and garage doors, from choosing one by its picture to altering it once it is in: what comes with the tools that put them in
// a wall, and what is said of one in its own panel.

import { DoorClosed, DoorOpen, FlipHorizontal2, FlipVertical2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { hungOn } from '../geom/doors'
import { ARCHES, riseOf, usualRise } from '../geom/arch'
import { closestOnSeg, levelWalls } from '../geom/geom'
import { sideOut } from '../model/doormarks'
import { inHand, sizesSaid, useDoors, workDoor } from '../model/doorway'
import { colour } from '../model/fields'
import { howOpen, isGarageDoor, lightsOf, lightsRange, PAINTS, roundOf, sizesOf, STYLE, STYLES, swings, type Size as Sold, type Style } from '../model/openstyles'
import { fitOpening } from '../model/openings'
import { findOpening } from '../model/ops'
import { archOver, mostHigh, restyle, retype } from '../model/setin'
import { useProject, useStore, useUi } from '../model/store'
import type { DoorStyle, ID, Opening, OpeningStyle, WindowStyle } from '../model/types'
import { StylePicture } from '../plan/OpeningMarks'
import { Field, Seg, Select, Toggle } from '../ui/kit'
import { Size } from '../ui/size'
import { Stepper } from './StairShapes'

export const GarageIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 21V9l9-5.5L21 9v12" />
    <path d="M7 21v-9h10v9M7 15h10M7 18h10" strokeWidth={1.5} />
  </svg>
)

// ───────────────────────── Pictures ─────────────────────────

const DOORS = STYLES.filter((s) => s.of === 'door' && !s.shut)
const GARAGE = STYLES.filter((s) => s.shut)
const WINDOWS = STYLES.filter((s) => s.of === 'window')
/** What one is called under its picture, among others of its kind. */
const short = (s: Style) => s.label.replace(/ (garage )?(doors?|window|shutter)$/, '').replace(/[- ]and[- ]/, ' & ')

interface Pick {
  value: OpeningStyle | undefined
  onChange: (s: OpeningStyle | undefined) => void
}
const Card = ({ id, picture, label, title, value, onChange, size }: Pick & { id: OpeningStyle | undefined; picture: OpeningStyle | 'door' | 'window'; label: string; title: string; size: number }) => (
  <button type="button" role="radio" aria-checked={value === id} className={`style-pick ${value === id ? 'on' : ''}`} title={title} onClick={() => onChange(id)}>
    <StylePicture id={picture} size={size} />
    <span>{label}</span>
  </button>
)
/** `plain`: what goes first is one that nobody has said the style of. */
function Styles({ label, list, plain, size, ...pick }: Pick & { label: string; list: Style[]; plain?: 'door' | 'window'; size: number }) {
  return (
    <div className="style-picks" role="radiogroup" aria-label={label}>
      {plain && <Card id={undefined} picture={plain} label="Plain" title={`Plain ${plain}`} size={size} {...pick} />}
      {list.map((s) => (
        <Card key={s.id} id={s.id} picture={s.id} label={short(s)} title={s.label} size={size} {...pick} />
      ))}
    </div>
  )
}

const mm = (n: number) => Math.round(n * 1000)
const soldAs = (s: Sold) => (s.full ? s.label : `${s.label} — ${mm(s.w)} × ${mm(s.h)}`)

// ───────────────────────── The tools ─────────────────────────

/** The styles to take the next one from, along the foot of the drawing. The last one chosen stays. */
export function OpeningBar() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const ref = useRef<HTMLSpanElement>(null)
  // whatever was chosen last is in view to begin with, wherever along the row it is
  useEffect(() => {
    const [on, bar] = [ref.current?.querySelector<HTMLElement>('.style-pick.on'), ref.current?.closest<HTMLElement>('.wirebar')]
    if (on && bar) bar.scrollLeft += on.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - on.offsetWidth) / 2
  }, [])
  const has = inHand(ui)
  if (!has) return null
  const { style } = has
  const sold = style ? sizesOf(style) : []
  const said = style && sizesSaid(p, has.kind, style)
  const pick = (s: OpeningStyle | undefined) => setUi({ openingSize: undefined, openingLike: undefined, ...(ui.tool === 'garage' ? { garageStyle: s as DoorStyle } : ui.tool === 'door' ? { doorStyle: s as DoorStyle } : { windowStyle: s as WindowStyle }) })
  return (
    <span className="style-bar" ref={ref}>
      <Styles
        label={ui.tool === 'garage' ? 'Style of garage door' : `Style of ${ui.tool}`}
        list={ui.tool === 'garage' ? GARAGE : ui.tool === 'door' ? DOORS : WINDOWS}
        plain={ui.tool === 'garage' ? undefined : has.kind}
        value={style}
        onChange={pick}
        size={34}
      />
      {style && sold.length > 1 && (
        <select className="input style-size" value={ui.openingLike ? 'like' : has.made ? ui.openingSize!.at : ''} onChange={(e) => setUi({ openingLike: undefined, openingSize: e.target.value === '' ? undefined : { style, at: Number(e.target.value) } })} aria-label="Size of the next one">
          {ui.openingLike && <option value="like">The same size</option>}
          <option value="">{said?.first}</option>
          {sold.map((s, i) => (
            <option key={i} value={i}>
              {i === said?.usual ? `Usual size — ${mm(s.w)} × ${mm(s.h)}` : soldAs(s)}
            </option>
          ))}
        </select>
      )}
    </span>
  )
}

// ───────────────────────── Its panel ─────────────────────────

const act = () => useStore.getState()

/** Open it or shut it, from its panel: on the job for whoever may change that, and on the screen for anybody else. */
export function OpenShut({ id }: { id: ID }) {
  const p = useProject()
  const doors = useDoors()
  const o = findOpening(p, id)?.o
  if (o?.kind !== 'door') return null
  const open = howOpen({ open: doors?.[id] ?? o.open })
  const stands = open >= 0.75 ? '1' : open > 0 ? '0.5' : '0'
  return (
    <div className="row open-shut">
      {open > 0 ? <DoorOpen size={18} /> : <DoorClosed size={18} />}
      <Seg
        value={stands}
        onChange={(v) => v !== stands && workDoor(id, Number(v))}
        options={[
          { value: '1', label: 'Open' },
          { value: '0.5', label: o.style === 'stable' ? 'Top half' : 'Half open' },
          { value: '0', label: 'Shut' },
        ]}
      />
    </div>
  )
}

/** What it is painted: one of the usual colours, any other, or as it comes. */
export function Paint({ value, onChange, usual, label = 'Colour' }: { value: string | undefined; onChange: (hex: string | undefined) => void; usual: string; label?: string }) {
  const own = value && !PAINTS.some((x) => x.hex === value)
  return (
    <Field label={label}>
      <div className="paints" role="radiogroup" aria-label={label}>
        <button type="button" role="radio" aria-checked={!value} className={`paint none ${value ? '' : 'on'}`} title={usual} aria-label={usual} onClick={() => onChange(undefined)}>
          <i />
        </button>
        {PAINTS.map((x) => (
          <button type="button" key={x.hex} role="radio" aria-checked={value === x.hex} className={`paint ${value === x.hex ? 'on' : ''}`} title={x.label} aria-label={x.label} onClick={() => onChange(x.hex)}>
            <i style={{ background: x.hex }} />
          </button>
        ))}
        <label className={`paint own ${own ? 'on' : ''}`} title="Any other colour">
          <i style={own ? { background: value } : undefined} />
          <input type="color" value={value ?? '#808080'} onChange={(e) => onChange(e.target.value)} aria-label="Any other colour" />
        </label>
      </div>
    </Field>
  )
}

/** What its leaves are called, for how many there are. */
const LEAVES: Partial<Record<OpeningStyle, string>> = { sliding: 'Panels' }

/** Everything there is to say of a door, a window or an open way through. */
export function OpeningPanel({ id }: { id: ID }) {
  const p = useProject()
  const f = findOpening(p, id)
  if (!f) return null
  const { l, o } = f
  /** Change it, one step of Undo to a thing changed. */
  const set = (what: string, fn: (o: Opening, level: typeof l) => void, visit?: number) =>
    act().mutate(
      (d) => {
        const x = findOpening(d, id)
        if (x) fn(x.o, x.l)
      },
      `op${what}${id}${visit === undefined ? '' : `:${visit}`}`,
      visit !== undefined,
    )
  const put = <K extends 'panels' | 'bars' | 'out' | 'colour' | 'frosted'>(k: K, v: Opening[K] | undefined) => set(k, (x) => void (v === undefined ? delete x[k] : (x[k] = v)))
  /** Give it a size, as big as its wall and its storey have room for, and keep all of it in the wall. */
  const size = (what: 'width' | 'height' | 'sill') => (n: number, visit: number) =>
    set(
      what,
      (x, lv) => {
        if (what === 'height') x.height = Math.max(0.3, Math.min(n, lv.height - x.sill))
        else if (what === 'sill') x.sill = Math.max(0, Math.min(n, lv.height - x.height))
        else {
          // an arch that is as high as it is for how wide it was goes on being that
          const usual = x.arch && Math.abs(x.arch.rise - usualRise(x.arch.as, { width: x.width, height: 9 })) < 0.003
          x.width = n
          Object.assign(x, fitOpening(lv, x))
          if (x.arch && usual) x.arch.rise = usualRise(x.arch.as, x)
        }
      },
      visit,
    )
  const flip = (what: 'hinge' | 'swing') => set(what, (x) => void (x[what] ? delete x[what] : (x[what] = 'other')))

  const s = o.style && STYLE[o.style]?.of === o.kind ? STYLE[o.style] : undefined
  const sold = s ? sizesOf(s.id) : []
  const at = sold.findIndex((x) => (x.full ? o.sill < 0.002 && o.height > l.height - 0.002 : Math.abs(x.w - o.width) < 0.002 && Math.abs(x.h - o.height) < 0.002 && (!x.panels || x.panels === lightsOf(o))))
  const [least, most] = lightsRange(o)
  const garage = isGarageDoor(o)
  const glazed = o.kind === 'window' ? s?.id !== 'louvre' : !!s && (s.glass || s.id === 'half')
  /** The small windows in a row across a garage door. */
  const lights = garage && s?.id !== 'roller'
  const pair = o.kind === 'door' && swings(o) && hungOn(o).length > 1
  const inside = !sideOut(levelWalls(l), o)
  const inGlass = levelWalls(l).some((w) => w.make && closestOnSeg(o, w.a, w.b).d < 0.06)
  const styles = (style: OpeningStyle | undefined) => set('style', (x, lv) => restyle(lv, x, style))
  return (
    <>
      <div className="opening-kind" role="group" aria-label="What it is">
        <Seg
          value={o.kind}
          onChange={(v) => v !== o.kind && set('kind', (x, lv) => retype(lv, x, v))}
          options={[
            { value: 'door', label: 'Door' },
            { value: 'window', label: 'Window' },
            { value: 'gap', label: 'Way through' },
          ]}
        />
      </div>
      {!inGlass && (
        <Field label="Top of it">
          <Seg value={o.arch?.as ?? 'square'} onChange={(v) => set('arch', (x, lv) => archOver(lv, x, v))} options={[{ value: 'square' as const, label: 'Square' }, ...ARCHES.map((x) => ({ value: x.id, label: x.label }))]} />
        </Field>
      )}
      <OpenShut id={id} />
      {o.kind === 'window' && <Styles label="Style of window" list={WINDOWS} plain="window" size={34} value={s?.id} onChange={styles} />}
      {o.kind === 'door' && <Styles label="Style of door" list={DOORS} plain="door" size={34} value={s?.id} onChange={styles} />}
      {o.kind === 'door' && (
        <Field label="Garage doors">
          <Styles label="Style of garage door" list={GARAGE} size={34} value={s?.id} onChange={styles} />
        </Field>
      )}
      {sold.length > 1 && (
        <Select
          label="Sizes sold"
          value={at < 0 ? '' : String(at)}
          onChange={(v) => {
            const to = sold[Number(v)]
            if (v !== '' && to)
              set('sold', (x, lv) => {
                Object.assign(x, { ...(to.full ? { sill: 0 } : { width: to.w }), height: Math.min(to.h, Math.max(0.3, mostHigh(x, lv.height))), ...(to.panels && { panels: to.panels }) })
                const as = x.arch?.as
                delete x.arch
                if (as) archOver(lv, x, as)
                if (x.kind === 'window') x.sill = Math.max(0, Math.min(x.sill, lv.height - 0.05 - x.height))
                Object.assign(x, fitOpening(lv, x))
              })
          }}
          options={[...(at < 0 ? [{ value: '', label: 'Another size' }] : []), ...sold.map((x, i) => ({ value: String(i), label: soldAs(x) }))]}
        />
      )}
      <div className="grid c3">
        <Size label="Width" value={o.width} min={0.3} onChange={size('width')} />
        <Size label="Height" value={o.height} min={0.3} onChange={size('height')} />
        <Size label="Sill" value={o.sill} min={0} onChange={size('sill')} />
        {o.arch && <Size label="Height of arch" value={riseOf(o)} min={0.03} onChange={(n, visit) => set('rise', (x) => void (x.arch && (x.arch.rise = Math.min(n, x.height - 0.05))), visit)} />}
      </div>
      {s && (
        <>
          {most > least && <Stepper label={o.kind === 'window' ? 'Lights' : (LEAVES[s.id] ?? 'Leaves')} value={lightsOf(o)} min={least} max={most} onChange={(n) => put('panels', n)} />}
          {glazed && <Stepper label="Glazing bars" value={o.bars ?? 0} max={6} onChange={(n) => put('bars', n || undefined)} />}
          {lights && <Stepper label="Windows across it" value={o.bars ?? 0} max={6} onChange={(n) => put('bars', n || undefined)} />}
          {roundOf(o).length > 0 && <Size label="Stands out" value={o.out ?? s.out ?? 0} min={0.1} onChange={(n, visit) => set('out', (x) => void (x.out = Math.min(1.5, n)), visit)} />}
          <Paint value={colour(o.colour)} usual="The usual colour" onChange={(hex) => put('colour', hex)} />
          {(glazed || s.id === 'louvre') && <Toggle label="Frosted glass" checked={!!o.frosted} onChange={(on) => put('frosted', on || undefined)} />}
        </>
      )}
      {o.kind === 'door' && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {!garage && !pair && (
            <button className="btn sm" onClick={() => flip('hinge')}>
              <FlipHorizontal2 size={15} /> {s?.moves === 'slide' ? 'Slides other way' : s?.moves === 'fold' ? 'Folds to other side' : 'Hinge other side'}
            </button>
          )}
          {(swings(o) || s?.moves === 'fold' || (garage && inside)) && (
            <button className="btn sm" onClick={() => flip('swing')}>
              <FlipVertical2 size={15} /> {s?.moves === 'up' ? 'Goes up other side' : 'Opens other way'}
            </button>
          )}
        </div>
      )}
      <div className="tiny faint">Drag it along its wall to move it.</div>
    </>
  )
}
