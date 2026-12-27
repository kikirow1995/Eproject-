// A table to fill in quickly. On a wide screen it works like a spreadsheet:
// Enter and the arrows move between rows, and a bar above it offers the usual
// marks for the column being worked in. On a phone each row opens as a card,
// with the same marks under the box being filled.

import { ArrowDownToLine, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { memo, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useStore } from '../model/store'
import { useIsPhone } from '../ui/kit'
import { colKey, remember, saved } from './phrases'
import { blanksBelow, blanksIn, fillBlanks, fillDown, KEPT_COLS, nextTick, offered, tickKey, tidy, type Worked } from './quick'
import { blank, isExpectedIn, typed, type ColumnDef, type Row } from './schema'
import { said } from './said'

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

function Cell({ col, value, onChange, onFocus, onLeave, mark, pos, locked, expected }: { locked?: boolean; /** Only the expected figure, not a reading. */ expected?: boolean; col: ColumnDef; value: string; onChange: (v: string) => void; onFocus: () => void; onLeave: () => void; mark: string; pos: string }) {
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
  if (col.type === 'select')
    return (
      <select className="cx-cell" disabled={locked} data-f={mark} data-pos={pos} value={value} onFocus={onFocus} onChange={(e) => onChange(e.target.value)} aria-label={col.label}>
        <option value="">—</option>
        {value && !col.options?.includes(value) && <option>{value}</option>}
        {col.options?.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    )
  return <input className={`cx-cell ${col.type === 'date' ? 'cx-date' : ''} ${expected ? 'cx-exp' : ''}`} title={expected ? 'Expected, not measured. Type over it with what you read.' : undefined} type={col.type === 'date' ? 'date' : 'text'} disabled={locked} data-f={mark} data-pos={pos} value={value} onFocus={onFocus} onBlur={onLeave} onChange={(e) => onChange(e.target.value)} aria-label={col.label} autoComplete="off" />
}

const TableRow = memo(function TableRow(props: { r: Row; i: number; columns: ColumnDef[]; mark: string; on: boolean; split: number; locked?: boolean; put: (r: number, c: number, v: string) => void; focus: (r: number, c: number) => void; leave: (r: number, c: number) => void; del: (i: number) => void }) {
  const { r, i, columns } = props
  return (
    <tr className={props.on ? 'cx-at' : ''}>
      {columns.map((c, ci) => (
        <td key={c.id} className={ci === props.split ? 'cx-split' : ''} style={{ minWidth: c.type === 'tick' ? 46 : c.type === 'date' ? 136 : c.id === 'bs' || c.id === 'rcdBs' ? 112 : c.id === 'irLL' || c.id === 'irLE' ? 58 : Math.max(46, (c.w ?? 4) * 15) }}>
          <Cell locked={props.locked} expected={isExpectedIn(r, c.id)} col={c} value={r[c.id] ?? ''} mark={`${props.mark}:r${i}:${c.id}`} pos={`${i}:${ci}`} onChange={(v) => props.put(i, ci, v)} onFocus={() => props.focus(i, ci)} onLeave={() => props.leave(i, ci)} />
        </td>
      ))}
      <td className="cx-edit">
        <button type="button" className="icon-btn sm" aria-label={`Delete row ${i + 1}`} tabIndex={-1} onClick={() => props.del(i)}>
          <Trash2 size={14} />
        </button>
      </td>
    </tr>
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
  /** Column where a second group begins, given a heavier line. */
  split?: number
  /** What a box comes to from the others on its row, where it can be worked out. */
  work?: (r: Row, col: string) => Worked | undefined
  /** Boxes still to fill in on a row, for its heading on a phone. */
  gaps?: (r: Row) => number
  locked?: boolean
  goto?: GoTo
}) {
  const phone = useIsPhone()
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [at, setAt] = useState<At | null>(null)
  const settings = useStore((s) => s.settings)
  const { columns } = props

  // the latest of everything, so that the handlers handed to the rows never change and only the row typed in is drawn again
  const live = useRef(props)
  live.current = props
  const start = useRef<{ pos: string; v: string }>({ pos: '', v: '' })

  const put = useCallback((r: number, c: number, v: string) => {
    const { rows, columns: cols, onChange } = live.current
    onChange(
      rows.map((x, n) => (n === r ? typed(x, cols[c].id, v) : x)),
      `r${r}${cols[c].id}`,
    )
  }, [])
  const focus = useCallback((r: number, c: number) => {
    start.current = { pos: `${r}:${c}`, v: live.current.rows[r]?.[live.current.columns[c].id] ?? '' }
    setAt({ r, c })
  }, [])
  const leave = useCallback(
    (r: number, c: number) => {
      const col = live.current.columns[c]
      const v = live.current.rows[r]?.[col.id] ?? ''
      const t = tidy(col, v)
      if (t !== v) put(r, c, t)
      if (KEPT_COLS.has(col.id) && t && t !== start.current.v) useStore.getState().setSettings((s) => void remember(s, colKey(col.id), t, 1))
    },
    [put],
  )
  const del = useCallback((i: number) => {
    const { rows, onChange } = live.current
    onChange(rows.filter((_, n) => n !== i))
    setAt(null)
    said(`Row ${i + 1} deleted`)
  }, [])

  const enter = (r: number, c: number) => {
    const el = root.current?.querySelector<HTMLElement>(`[data-pos="${r}:${c}"]`)
    if (!el) return false
    el.focus()
    if (el instanceof HTMLInputElement) el.select()
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    return true
  }

  const keys = (e: KeyboardEvent) => {
    const pos = (e.target as HTMLElement).dataset?.pos
    if (!pos) return
    const [r, c] = pos.split(':').map(Number)
    const sel = e.target instanceof HTMLSelectElement
    if (e.key === 'Enter') {
      e.preventDefault()
      enter(r + (e.shiftKey ? -1 : 1), c)
    } else if (!sel && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      enter(r + (e.key === 'ArrowDown' ? 1 : -1), c)
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault()
      props.onChange(fillDown(props.rows, r, columns[c].id))
    }
  }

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

  const add = () => {
    props.onChange([...props.rows, Object.fromEntries(columns.map((c) => [c.id, '']))])
    setOpen(props.rows.length)
  }

  const cell = at && props.rows[at.r] ? { col: columns[at.c], value: props.rows[at.r][columns[at.c].id] ?? '' } : null

  /** The marks for the box being worked in, and the fills. */
  const quick = (step: boolean) => {
    if (!at || !cell) return null
    const { col, value } = cell
    const options = offered(col, props.rows, saved(settings, colKey(col.id)), props.rows[at.r])
    const below = blank(value) ? 0 : blanksBelow(props.rows, at.r, col.id)
    const empty = blanksIn(props.rows, col.id)
    const keep = (e: { preventDefault: () => void }) => e.preventDefault()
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
        {options.map((o) => (
          <button
            key={o}
            type="button"
            className={`cx-chip ${value === o ? 'cx-on' : ''}`}
            onPointerDown={keep}
            onClick={() => {
              put(at.r, at.c, o)
              // on to the next row, ready for the next tap
              if (step) window.setTimeout(() => enter(at.r + 1, at.c), 0)
            }}
          >
            {o}
          </button>
        ))}
        {below > 0 && (
          <button type="button" className="cx-chip cx-act" title="Copy this value into the empty boxes below it (Ctrl+D)" onPointerDown={keep} onClick={() => props.onChange(fillDown(props.rows, at.r, col.id))}>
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

  const addBtn = (
    <div className="row wrap cx-edit" style={{ marginTop: 8, gap: 6 }}>
      <button type="button" className="btn sm" onClick={add}>
        <Plus size={14} /> {props.addLabel ?? 'Add row'}
      </button>
      {props.extra}
    </div>
  )

  if (phone)
    return (
      <div ref={root} className="col gap4 cx-sched" onKeyDown={keys}>
        {props.rows.map((r, i) => {
          const isOpen = open === i
          const head = columns
            .slice(0, 3)
            .filter((c) => c.type !== 'tick')
            .map((c) => r[c.id])
            .filter(Boolean)
            .slice(0, 2)
            .join(' · ')
          const gaps = props.locked ? 0 : (props.gaps?.(r) ?? 0)
          return (
            <div key={i} className="card tight">
              <div className="cx-rowhead" role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && setOpen(isOpen ? null : i)}>
                {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <b className="grow two-lines">{head || `Row ${i + 1}`}</b>
                {gaps > 0 && <span className="cx-gap">{gaps} to fill</span>}
                <button
                  type="button"
                  className="icon-btn sm cx-edit"
                  aria-label={`Delete row ${i + 1}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    del(i)
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              {isOpen && (
                <div className="grid c2" style={{ marginTop: 8 }}>
                  {columns.map((c, ci) => (
                    <div key={c.id} style={{ display: 'contents' }}>
                      <div className="field">
                        <label>
                          {c.label}
                          {isExpectedIn(r, c.id) && <span className="cx-exptag"> · expected</span>}
                        </label>
                        <Cell locked={props.locked} expected={isExpectedIn(r, c.id)} col={c} value={r[c.id] ?? ''} mark={`${props.mark}:r${i}:${c.id}`} pos={`${i}:${ci}`} onChange={(v) => put(i, ci, v)} onFocus={() => focus(i, ci)} onLeave={() => leave(i, ci)} />
                      </div>
                      {/* under the pair the box is in */}
                      {at?.r === i && (ci === at.c + (at.c % 2 === 0 ? 1 : 0) || (ci === at.c && ci === columns.length - 1)) && <div className="cx-chips cx-cellchips cx-edit">{quick(false)}</div>}
                    </div>
                  ))}
                  {i < props.rows.length - 1 && (
                    <button
                      type="button"
                      className="btn"
                      style={{ gridColumn: '1 / -1' }}
                      onClick={() => {
                        setOpen(i + 1)
                        setAt(null)
                        window.setTimeout(() => root.current?.children[i + 1]?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30)
                      }}
                    >
                      Next row
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
        {props.rows.length === 0 && <div className="small muted">Nothing entered yet.</div>}
        {addBtn}
      </div>
    )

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
              {quick(true)}
            </>
          ) : (
            <span className="small muted">Click a box to see its usual values here. Enter moves down, Ctrl+D fills down.</span>
          )}
        </div>
      )}
      <div className="table-wrap">
        <table className={`tbl sched cx-sched ${props.split !== undefined ? 'cx-stay' : ''}`}>
          <thead>
            <tr>
              {columns.map((c, ci) => (
                <th key={c.id} title={c.label} className={ci === props.split ? 'cx-split' : ''}>
                  {c.short ?? c.label}
                </th>
              ))}
              <th className="cx-edit" />
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r, i) => (
              <TableRow key={i} r={r} i={i} columns={columns} mark={props.mark} on={at?.r === i} split={props.split ?? -1} locked={props.locked} put={put} focus={focus} leave={leave} del={del} />
            ))}
            {props.rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} className="muted">
                  Nothing entered yet.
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
