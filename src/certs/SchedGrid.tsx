// A table to fill in quickly. On a wide screen it works like a spreadsheet:
// Enter and the arrows move between rows, and a bar above it offers the usual
// marks for the column being worked in. On a phone each row opens as a card,
// with the same marks under the box being filled.

import { ArrowDownToLine, ChevronDown, ChevronRight, CopyPlus, Plus, Trash2 } from 'lucide-react'
import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { today } from '../model/ops'
import { useStore } from '../model/store'
import { typeOn } from '../ui/caret'
import { useIsPhone, useScreen } from '../ui/kit'
import { answersOf, isFact, isPressed, mayBeToday, onOneLine, toneOf } from './answers'
import './certs.css'
import './editor.css'
import { useOneOff } from './once'
import { colKey, remember, saved } from './phrases'
import { Presses } from './Presses'
import { blanksBelow, blanksIn, fillBlanks, fillDown, KEPT_COLS, nextTick, tickKey, tidy, type Worked } from './quick'
import { blank, dateText, isExpectedIn, typed, type ColumnDef, type Row } from './schema'
import { said } from './said'
import { useWidening } from './steady'
import { boxesOf, goOn, headsOver, isReading, isResult, isTight, leastsOf, newLine, offers, outcomeOf, sentencesIn, slides, twoToALine, widthsOf, type Place } from './tables'

interface At {
  r: number
  c: number
}

export interface GoTo {
  mark: string
  row: number
  col: string
  n: number
}

const tickColour = (v: string) => (v === '✓' ? 'var(--ok)' : v === '✗' ? 'var(--bad)' : v ? 'var(--text)' : 'var(--faint)')

interface CellProps {
  col: ColumnDef
  value: string
  onChange: (v: string) => void
  onFocus: () => void
  onLeave: () => void
  mark: string
  pos: string
  locked?: boolean
  /** Only the expected figure, not a reading. */
  expected?: boolean
  /** On a card there is room for a few answers side by side. */
  card?: boolean
  /** More than a word or two goes in it. */
  grows?: boolean
  /** What it says while it is empty, where there is no label by it. */
  blank?: string
}

function Cell({ col, value, onChange, onFocus, onLeave, mark, pos, locked, expected, card, grows, blank }: CellProps) {
  if (col.type === 'tick')
    return (
      <button
        type="button"
        className="cx-tick"
        disabled={locked}
        data-f={mark}
        data-pos={pos}
        style={{ color: tickColour(value), fontSize: value.length > 1 ? 11 : undefined }}
        aria-label={`${col.label}: ${value || 'not recorded'}`}
        onFocus={onFocus}
        onClick={() => onChange(nextTick(value))}
        onKeyDown={(e) => {
          const v = tickKey(e.key)
          if (v === undefined || e.ctrlKey || e.metaKey) return
          e.preventDefault()
          onChange(v)
        }}
      >
        {value || '–'}
      </button>
    )
  if (col.type === 'select' && card && isPressed({ type: 'select', options: col.options })) {
    const list = answersOf(col)
    return (
      <div data-f={mark} data-pos={pos}>
        <Presses className="cx-answers" options={value && !list.includes(value) ? [...list, value] : list} on={value} tone={(o) => toneOf(o, isFact(col))} label={col.label} locked={locked} onPick={(o) => onChange(value === o ? '' : o)} />
      </div>
    )
  }
  // what can only be read is in words, on as many lines as they take: a box would cut them short
  if (locked)
    return (
      <div className={`cx-cell cx-said ${expected ? 'cx-exp' : ''}`} title={expected ? 'Expected, not measured.' : undefined} data-f={mark} data-pos={pos} role="group" aria-label={col.label}>
        {dateText(value)}
      </div>
    )
  if (col.type === 'select')
    return (
      <select className="cx-cell" data-f={mark} data-pos={pos} value={value} onFocus={onFocus} onChange={(e) => onChange(e.target.value)} aria-label={col.label}>
        <option value="">{blank ?? '—'}</option>
        {value && !col.options?.includes(value) && <option>{value}</option>}
        {answersOf(col).map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    )
  if (grows) return <textarea className="cx-cell cx-line" rows={1} data-f={mark} data-pos={pos} value={value} onFocus={onFocus} onBlur={onLeave} placeholder={blank} onChange={(e) => onChange(e.target.value)} aria-label={col.label} autoComplete="off" enterKeyHint="next" />
  // a date written in words is only text
  const day = col.type === 'date' && (!value || /^\d{4}-\d{2}-\d{2}$/.test(value))
  return <input className={`cx-cell ${day ? 'cx-date' : ''} ${expected ? 'cx-exp' : ''}`} title={expected ? 'Expected, not measured. Type over it with what you read.' : undefined} type={day ? 'date' : 'text'} data-f={mark} data-pos={pos} value={onOneLine(value)} onFocus={onFocus} onBlur={onLeave} placeholder={blank} onChange={(e) => onChange(e.target.value)} aria-label={col.label} autoComplete="off" enterKeyHint={card ? 'next' : undefined} />
}

/** What a line can have done to it. The same functions for as long as the table is there, so that only the line typed in is drawn again. */
interface Acts {
  put: (r: number, c: number, v: string) => void
  focus: (r: number, c: number) => void
  leave: (r: number, c: number) => void
  /** `when` it was pressed. */
  del: (i: number, when: number) => void
  open: (i: number | null) => void
  next: (i: number) => void
}
interface LineProps extends Acts {
  r: Row
  i: number
  columns: ColumnDef[]
  mark: string
  locked?: boolean
  fixed?: boolean
  /** The lines count themselves. */
  counts: boolean
}

const TableRow = memo(function TableRow(props: LineProps & { on: boolean; starts: ReadonlySet<number>; /** The columns whose boxes are as tall as what they say. */ tall: ReadonlySet<string>; /** What it is known by stays in sight. */ keep: boolean }) {
  const { r, i, columns } = props
  return (
    <tr className={props.on ? 'cx-at' : ''}>
      {props.counts && <td className={`cx-n ${props.keep ? 'cx-keep' : ''}`}>{i + 1}</td>}
      {columns.map((c, ci) => (
        <td key={c.id} className={props.starts.has(ci) ? 'cx-split' : props.keep && !ci ? 'cx-keep' : ''}>
          <Cell grows={props.tall.has(c.id)} locked={props.locked} expected={isExpectedIn(r, c.id)} col={c} value={r[c.id] ?? ''} mark={`${props.mark}:r${i}:${c.id}`} pos={`${i}:${ci}`} onChange={(v) => props.put(i, ci, v)} onFocus={() => props.focus(i, ci)} onLeave={() => props.leave(i, ci)} />
        </td>
      ))}
      {!props.fixed && (
        <td className="cx-edit">
          <button type="button" className="icon-btn sm" aria-label={`Delete row ${i + 1}`} tabIndex={-1} onClick={(e) => props.del(i, e.timeStamp)}>
            <Trash2 size={14} />
          </button>
        </td>
      )}
    </tr>
  )
})

/** The boxes of a card, two beside each other where they fit, with what is offered for the one being worked in under the line it is on. */
function CardBoxes({ from = 0, places, at, chips, ...props }: LineProps & { /** The first one that is not in the heading. */ from?: number; places: Place[]; at?: number; chips?: ReactNode }) {
  const { r, i, columns } = props
  const under = at === undefined ? -1 : places[at].last
  return columns.map((c, ci) =>
    ci < from ? null : (
      <Fragment key={c.id}>
        {places[ci].head && <div className="cx-over">{places[ci].head}</div>}
        <div className={`field ${places[ci].full ? 'cx-full' : ''}`}>
          <label>
            {c.label}
            {isExpectedIn(r, c.id) && <span className="cx-exptag"> · expected</span>}
          </label>
          <Cell card grows={places[ci].grows} locked={props.locked} expected={isExpectedIn(r, c.id)} col={c} value={r[c.id] ?? ''} mark={`${props.mark}:r${i}:${c.id}`} pos={`${i}:${ci}`} onChange={(v) => props.put(i, ci, v)} onFocus={() => props.focus(i, ci)} onLeave={() => props.leave(i, ci)} />
        </div>
        {ci === under && <div className="cx-chips cx-cellchips cx-edit">{chips}</div>}
      </Fragment>
    ),
  )
}

const Bin = ({ i, del }: Pick<LineProps, 'i' | 'del'>) => (
  <button
    type="button"
    className="icon-btn sm cx-edit"
    aria-label={`Delete row ${i + 1}`}
    onClick={(e) => {
      e.stopPropagation()
      del(i, e.timeStamp)
    }}
  >
    <Trash2 size={14} />
  </button>
)

interface CardProps extends LineProps {
  /** The box being worked in, and what is offered for it. */
  at?: number
  chips?: ReactNode
  places: Place[]
}

const Card = memo(function Card(props: CardProps & { isOpen: boolean; gaps: number; last: boolean; result?: ColumnDef }) {
  const { r, i, columns, isOpen, result } = props
  const head = columns
    .slice(0, 3)
    .filter((c) => c.type !== 'tick' && c.type !== 'date' && c !== result)
    .map((c) => r[c.id])
    .filter(Boolean)
    .slice(0, 2)
    .join(' · ')
  const came = result && r[result.id]
  return (
    <div className="card tight">
      <div className="cx-rowhead" role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => props.open(isOpen ? null : i)} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && props.open(isOpen ? null : i)}>
        {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        {props.counts && <span className="cx-no">{i + 1}</span>}
        <b className="grow two-lines">{head || (props.counts ? '' : `Row ${i + 1}`)}</b>
        {props.gaps > 0 && <span className="cx-gap">{props.gaps} to fill</span>}
        {came && !isOpen && <span className={`cx-came ${toneOf(came)}`}>{came}</span>}
        {!props.fixed && <Bin i={i} del={props.del} />}
      </div>
      {isOpen && (
        <div className="grid c2 cx-cardbody">
          <CardBoxes {...props} />
          {!props.last && (
            <button type="button" className="btn cx-full" onClick={() => props.next(i)}>
              Next row
            </button>
          )}
        </div>
      )}
    </div>
  )
})

/** A line of so few boxes that there is nothing to open: the first of them is its heading, and says what goes in it for as long as it is empty. */
const Flat = memo(function Flat(props: CardProps) {
  const { r, i, columns } = props
  return (
    <div className="card tight cx-flat">
      <div className="row cx-lead">
        {props.counts && <span className="cx-no">{i + 1}</span>}
        <Cell card grows={props.places[0].grows} blank={columns[0].label} locked={props.locked} col={columns[0]} value={r[columns[0].id] ?? ''} mark={`${props.mark}:r${i}:${columns[0].id}`} pos={`${i}:0`} onChange={(v) => props.put(i, 0, v)} onFocus={() => props.focus(i, 0)} onLeave={() => props.leave(i, 0)} />
        {!props.fixed && <Bin i={i} del={props.del} />}
      </div>
      {props.at === 0 && <div className="cx-chips cx-cellchips cx-edit">{props.chips}</div>}
      <div className="grid c2 cx-cardbody">
        <CardBoxes {...props} from={1} />
      </div>
    </div>
  )
})

export function SchedGrid(props: {
  columns: ColumnDef[]
  rows: Row[]
  onChange: (rows: Row[], key?: string) => void
  addLabel?: string
  /** Beside the button that adds a line. */
  extra?: ReactNode
  /** Start of the box marks: `b0` gives `b0:r3:zs`. */
  mark: string
  /** Column where a second group begins, given a heavier line. The first two stay in sight. */
  split?: number
  /** What a box comes to from the others on its row, where it can be worked out. */
  work?: (r: Row, col: string) => Worked | undefined
  /** Boxes still to fill in on a row, for its heading on a phone. */
  gaps?: (r: Row) => number
  locked?: boolean
  goto?: GoTo
  /** Those lines and no others. */
  fixed?: boolean
  /** The column that counts the lines by itself, so it is not a box. */
  numbered?: string
  /** Headings over several columns, from the left: see the table of a form. */
  groups?: [label: string, over: number][]
  /** What it says with nothing on it. */
  none?: string
}) {
  const phone = useIsPhone()
  const finger = useScreen('(pointer: coarse)')
  const root = useRef<HTMLDivElement>(null)
  // the one line it begins with, with nothing in it yet, is there to be filled in
  const [open, setOpen] = useState<number | null>(() => (props.rows.length === 1 && !props.locked && props.columns.every((c) => c.id === props.numbered || blank(props.rows[0][c.id])) ? 0 : null))
  const [at, setAt] = useState<At | null>(null)
  const settings = useStore((s) => s.settings)
  const { columns: all, numbered, groups } = props
  const columns = useMemo(() => boxesOf({ columns: all, numbered }), [all, numbered])
  const heads = useMemo(() => headsOver({ columns: all, numbered, groups }), [all, numbered, groups])
  const flat = phone && columns.length > 1 && columns.length <= 3 && !!(!columns[0].type || (columns[0].type === 'select' && !isPressed({ type: 'select', options: columns[0].options })))
  const places = useMemo(() => (flat ? [{ full: true, grows: !columns[0].type, last: 0 }, ...twoToALine(columns.slice(1), heads).map((x) => ({ ...x, last: x.last + 1 }))] : twoToALine(columns, heads)), [columns, heads, flat])
  const starts = useMemo(() => new Set(props.split !== undefined ? [props.split] : columns.flatMap((c, i) => (i && heads.has(c.id) ? [i] : []))), [columns, heads, props.split])
  const result = useMemo(() => outcomeOf(columns), [columns])
  // the widths go by what was in it when it was opened, or got a line more or less, or had something put in it that was cut short:
  // while somebody types nothing moves
  const [seen, setSeen] = useState(props.rows)
  if (seen.length !== props.rows.length) setSeen(props.rows)
  const widths = useMemo(() => (phone ? [] : widthsOf(columns, seen)), [columns, seen, phone])
  // a table of few boxes gives way before it slides, so that the end of every line is in sight
  const leasts = useMemo(() => (phone || slides(columns) ? undefined : leastsOf(columns, seen)), [columns, seen, phone])
  const [tall] = useState(() => (props.fixed ? sentencesIn(columns, props.rows) : new Set<string>()))

  // the latest of everything, so that the handlers handed to the rows never change and only the row typed in is drawn again
  const live = useRef({ ...props, columns, widths })
  live.current = { ...props, columns, widths }
  const start = useRef<{ pos: string; v: string }>({ pos: '', v: '' })

  const put = useCallback((r: number, c: number, v: string) => {
    const { rows, columns: cols, onChange } = live.current
    // what is typed is one thing to undo, and each answer that is chosen is one of its own
    onChange(
      rows.map((x, n) => (n === r ? typed(x, cols[c].id, v) : x)),
      cols[c].type === 'select' ? undefined : `r${r}${cols[c].id}`,
    )
  }, [])
  const focus = useCallback((r: number, c: number) => {
    start.current = { pos: `${r}:${c}`, v: live.current.rows[r]?.[live.current.columns[c].id] ?? '' }
    setAt({ r, c })
  }, [])
  const widen = useWidening(root, () => setSeen(live.current.rows))
  const leave = useCallback(
    (r: number, c: number) => {
      const col = live.current.columns[c]
      const v = live.current.rows[r]?.[col.id] ?? ''
      const t = tidy(col, v)
      if (t !== v) put(r, c, t)
      if (!col.type && isTight(live.current.widths[c], t)) widen()
      if (KEPT_COLS.has(col.id) && t && t !== start.current.v) useStore.getState().setSettings((s) => void remember(s, colKey(col.id), t, 1))
    },
    [put, widen],
  )
  const once = useOneOff()
  const del = useCallback(
    (i: number, when: number) => {
      if (!once(when, 'off')) return
      const { rows, onChange } = live.current
      onChange(rows.filter((_, n) => n !== i))
      setAt(null)
      setOpen(null)
      said(`Row ${i + 1} deleted`)
    },
    [once],
  )
  const show = useCallback((i: number | null) => {
    setOpen(i)
    setAt(null)
  }, [])
  /** Open one, and bring its top to the top. */
  const next = useCallback((i: number) => {
    setOpen(i + 1)
    setAt(null)
    window.setTimeout(() => root.current?.querySelectorAll(':scope > .card')[i + 1]?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30)
  }, [])

  const enter = (r: number, c: number) => {
    const box = root.current?.querySelector<HTMLElement>(`[data-pos="${r}:${c}"]`)
    const el = box?.matches('input,select,textarea,button') ? box : box?.querySelector<HTMLElement>('[tabindex="0"]')
    if (!el) return false
    typeOn(el, false)
    if (el instanceof HTMLInputElement) el.select()
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    return true
  }

  const keys = (e: KeyboardEvent) => {
    const pos = (e.target as HTMLElement).dataset?.pos
    if (!pos) return
    const [r, c] = pos.split(':').map(Number)
    const sel = e.target instanceof HTMLSelectElement
    if (e.key === 'Enter' && phone) {
      // on to the next box of the same line that can be typed in: the lines under it are folded away
      e.preventDefault()
      const to = columns.findIndex((x, n) => n > c && (!x.type || x.type === 'date'))
      if (to < 0) (e.target as HTMLElement).blur()
      else enter(r, to)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      enter(r + (e.shiftKey ? -1 : 1), c)
    } else if (!sel && !(e.target instanceof HTMLTextAreaElement) && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      enter(r + (e.key === 'ArrowDown' ? 1 : -1), c)
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault()
      props.onChange(fillDown(props.rows, r, columns[c].id))
    }
  }

  // the bar of usual values stays in sight over a long table, and is taller for some boxes than for others: the one it is about is never under it
  const says = at ? props.rows[at.r]?.[columns[at.c]?.id] : undefined
  useLayoutEffect(() => {
    if (!at || phone) return
    const clear = () => {
      const cell = root.current?.querySelector(`[data-pos="${at.r}:${at.c}"]`)
      const on = document.activeElement
      // once it has been left, the page is where whatever is worked in now wants it
      if (!on || !cell?.contains(on)) return
      // a box to type in is brought out from behind the columns that stay by the browser itself, and a list or a mark that is tabbed to is not
      if (!on.matches('input, textarea') && on.matches(':focus-visible')) cell.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      const [bar, box] = [root.current?.querySelector('.cx-quick'), cell].map((x) => x?.getBoundingClientRect())
      const under = bar && box && box.bottom > bar.top ? bar.bottom + 6 - box.top : 0
      if (under > 0) root.current?.closest('.cert-main, .page')?.scrollBy(0, -under)
    }
    // after the box has been put back where it was (see useSteady), and before any of it is seen
    queueMicrotask(clear)
    // the bar is in another place once a keyboard has come up or gone. What is typed in is brought clear of the keyboard first
    const keyboard = new MutationObserver(() => requestAnimationFrame(clear))
    keyboard.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => keyboard.disconnect()
  }, [at, phone, says])

  // the check before issue sends the user to a box: on a phone its row has to be opened first
  const g = props.goto
  useEffect(() => {
    if (!g || g.mark !== props.mark) return
    if (phone) setOpen(g.row)
    const c = columns.findIndex((x) => x.id === g.col)
    const id = window.setTimeout(() => {
      if (c >= 0) enter(g.row, c)
      root.current?.querySelector(`[data-pos="${g.row}:${c}"]`)?.scrollIntoView({ block: 'center', inline: 'center' })
    }, 60)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.n])

  /** To a line that has just been put there: on a phone to its card, elsewhere to the first of its boxes that is empty. */
  const goTo = (rows: Row[], n: number) => {
    props.onChange(rows)
    if (phone) return next(n - 1)
    const c = Math.max(0, columns.findIndex((x) => blank(rows[n][x.id])))
    window.setTimeout(() => enter(n, c), 0)
  }
  const again = props.locked || props.fixed ? undefined : goOn({ columns: all, numbered }, props.rows, props.split === undefined ? isResult : isReading)

  const cell = at && props.rows[at.r] && columns[at.c] ? { col: columns[at.c], value: props.rows[at.r][columns[at.c].id] ?? '' } : null

  /** The marks for the box being worked in, and the fills. */
  const quick = (step: boolean) => {
    if (!at || !cell) return null
    const { col, value } = cell
    const keep = (e: { preventDefault: () => void }) => e.preventDefault()
    // a day is offered as it is written, and kept as days are
    const days = col.type === 'date' ? [...new Set([...(mayBeToday(col) ? [today()] : []), ...props.rows.map((r) => r[col.id] ?? '').filter((v) => !blank(v))])].slice(0, 4) : []
    const options: [v: string, says: string][] = col.type === 'date' ? days.map((v) => [v, v === today() && mayBeToday(col) ? 'Today' : dateText(v)]) : offers(col, props.rows, saved(settings, colKey(col.id)), props.rows[at.r]).map((v) => [v, v])
    const below = blank(value) ? 0 : blanksBelow(props.rows, at.r, col.id)
    const empty = blanksIn(props.rows, col.id)
    const sum = props.work?.(props.rows[at.r], col.id)
    return (
      <>
        {sum && sum.v !== value && (
          <button
            type="button"
            className="cx-chip cx-act"
            title={`Worked out: ${sum.how}. The remarks say so.`}
            onPointerDown={keep}
            onClick={() =>
              props.onChange(
                props.rows.map((x, n) => {
                  if (n !== at.r) return x
                  const said = x.remarks ?? ''
                  return typed({ ...x, remarks: said.includes(sum.remark) ? said : [said.trim(), sum.remark].filter(Boolean).join('; ') }, col.id, sum.v)
                }),
              )
            }
          >
            = {sum.v} <span className="tiny">{sum.how}</span>
          </button>
        )}
        {options.map(([v, says]) => (
          <button
            key={v}
            type="button"
            className={`cx-chip ${value === v ? 'cx-on' : ''}`}
            onPointerDown={keep}
            onClick={() => {
              put(at.r, at.c, v)
              // on to the next row, ready for the next tap
              if (step) window.setTimeout(() => enter(at.r + 1, at.c), 0)
            }}
          >
            {says}
          </button>
        ))}
        {below > 0 && (
          <button type="button" className="cx-chip cx-act" title={`Copy this value into the empty boxes below it${finger ? '' : ' (Ctrl+D)'}`} onPointerDown={keep} onClick={() => props.onChange(fillDown(props.rows, at.r, col.id))}>
            <ArrowDownToLine size={13} style={{ verticalAlign: -2 }} /> Fill down {below}
          </button>
        )}
        {col.type === 'tick' && empty > 1 && (
          <button type="button" className="cx-chip cx-act" title="Tick every box in this column that is still empty" onPointerDown={keep} onClick={() => props.onChange(fillBlanks(props.rows, col.id, '✓'))}>
            Rest ✓
          </button>
        )}
        {!blank(value) && (
          <button type="button" className="cx-chip cx-act" onPointerDown={keep} onClick={() => put(at.r, at.c, '')}>
            Clear
          </button>
        )}
      </>
    )
  }

  const addBtn = !props.fixed && (
    <div className="row wrap cx-edit" style={{ marginTop: 8, gap: 6 }}>
      <button type="button" className="btn sm" onClick={(e) => once(e.timeStamp, 'add') && goTo([...props.rows, newLine({ columns: all, numbered })], props.rows.length)}>
        <Plus size={14} /> {props.addLabel ?? 'Add row'}
      </button>
      {again && (
        <button type="button" className="btn sm" title="The last line once more, with the next number and without its results" onClick={(e) => once(e.timeStamp, 'add') && goTo(again.rows, again.at)}>
          <CopyPlus size={14} /> Same again
        </button>
      )}
      {props.extra}
    </div>
  )
  const empty = props.none ?? (props.locked ? 'Nothing recorded.' : 'Nothing entered yet.')
  const line = { columns, mark: props.mark, locked: props.locked, fixed: props.fixed, counts: !!numbered, put, focus, leave, del, open: show, next }

  if (phone)
    return (
      <div ref={root} className="col gap4 cx-sched" onKeyDown={keys}>
        {props.rows.map((r, i) => {
          const here = at?.r === i && (flat || open === i)
          const box = { ...line, r, i, places, at: here ? at.c : undefined, chips: here ? quick(false) : undefined }
          return flat ? <Flat key={i} {...box} /> : <Card key={i} {...box} isOpen={open === i} gaps={props.locked ? 0 : (props.gaps?.(r) ?? 0)} last={i === props.rows.length - 1} result={result} />
        })}
        {props.rows.length === 0 && <div className="small muted">{empty}</div>}
        {addBtn}
      </div>
    )

  const wide = columns.length + (numbered ? 1 : 0) + (props.fixed ? 0 : 1)
  // with more boxes than there is room for, as there is on a phone held sideways for one of few, it has to stay plain which line is
  // being filled in. A board has two that stay: see cx-stay
  const keep = props.split === undefined
  const [one, two = 0] = leasts ?? widths
  const [first, beside] = numbered ? [44, one] : [one, keep ? 0 : two]
  const stays = { '--first': `${first}px`, '--keep': `${first + beside + 14}px` } as CSSProperties
  return (
    <div ref={root} onKeyDown={keys}>
      {!props.locked && props.rows.length > 0 && (
        <div className="cx-quick cx-edit">
          {cell && at ? (
            <>
              <span className="cx-where">
                {cell.col.label}
                {props.rows.length > 1 ? `, row ${at.r + 1}` : ''}
              </span>
              <div key={at.c} className="cx-strip">
                {quick(true)}
              </div>
            </>
          ) : (
            <span className="small muted">{finger ? 'Press a box to see its usual values here.' : 'Click a box to see its usual values here. Enter moves down, Ctrl+D fills down.'}</span>
          )}
        </div>
      )}
      <div className="table-wrap">
        <table className={`tbl sched cx-sched ${props.split !== undefined ? 'cx-stay' : ''} ${tall.size ? 'cx-tall' : ''} ${keep ? 'cx-keeps' : ''} ${leasts ? 'cx-fits' : ''}`} style={stays}>
          <thead>
            {!!groups?.length && (
              <tr className="cx-groups">
                {groups.map(([label, over], i) => (
                  <th key={i} colSpan={over} className={i ? 'cx-split' : ''}>
                    {label}
                  </th>
                ))}
                {groups.reduce((n, [, over]) => n - over, all.length) > 0 && <th colSpan={groups.reduce((n, [, over]) => n - over, all.length)} className="cx-split" />}
                {!props.fixed && <th className="cx-edit" />}
              </tr>
            )}
            <tr>
              {numbered && <th className={`cx-n ${keep ? 'cx-keep' : ''}`}>{all.find((c) => c.id === numbered)?.short ?? all.find((c) => c.id === numbered)?.label}</th>}
              {columns.map((c, ci) => (
                <th key={c.id} title={c.label} className={starts.has(ci) ? 'cx-split' : keep && !ci ? 'cx-keep' : ''} style={!props.rows.length ? undefined : leasts ? { width: widths[ci], minWidth: leasts[ci] } : { minWidth: widths[ci] }}>
                  {c.upright ? <span className="cx-upright">{c.short ?? c.label}</span> : (c.short ?? c.label)}
                </th>
              ))}
              {!props.fixed && <th className="cx-edit" />}
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r, i) => (
              <TableRow key={i} {...line} r={r} i={i} on={at?.r === i} starts={starts} tall={tall} keep={keep} />
            ))}
            {props.rows.length === 0 && (
              <tr>
                <td colSpan={wide} className="muted cx-empty">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {addBtn}
    </div>
  )
}
