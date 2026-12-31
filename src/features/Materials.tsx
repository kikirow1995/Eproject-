// What a job takes: everything counted from the drawing with what each costs, and whatever else is thought of on the way.

import { Download, FileText, Plus, Send, Trash2 } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { safeName, saveCsv } from '../model/actions'
import { EXTRA_AT, movedTo, newExtra, orderWords } from '../model/extras'
import { MAT_GROUPS, type MatRow } from '../model/materials'
import { pricedNames } from '../model/pricelist'
import { money, priceOf } from '../model/quote'
import { useProject, useStore } from '../model/store'
import type { Extra, ID, Trade } from '../model/types'
import { sendFile } from '../platform/send'
import { NumInput } from '../ui/kit'
import { setTrade } from './papers'
import { openSettings } from './jobs'
import './work.css'

/** The names of what has a price, for a box to offer. */
export function PriceNames({ id, prices }: { id: string; prices: Trade['prices'] }) {
  const names = useMemo(() => pricedNames(prices), [prices])
  return (
    <datalist id={id}>
      {names.map((n) => (
        <option key={n} value={n} />
      ))}
    </datalist>
  )
}

/** A short list of things got in for the job, or still to be got. `at`: what a new one starts as. */
export function Extras({ list, onChange, at, day, prices }: { list: readonly Extra[]; onChange: (list: Extra[]) => void; at: Extra['at']; day?: string; prices: Trade['prices'] }) {
  const id = useId()
  /** The one just put in, to be typed in straight away. */
  const [fresh, setFresh] = useState<ID>()
  const add = () => {
    const x = newExtra(at, day)
    setFresh(x.id)
    onChange([...list, x])
  }
  const put = (x: Extra) => onChange(list.map((y) => (y.id === x.id ? x : y)))
  return (
    <div className="col gap8">
      <PriceNames id={id} prices={prices} />
      {list.map((x) => (
        <div key={x.id} className="got-row">
          <input value={x.text} list={id} autoFocus={x.id === fresh} placeholder="Such as: 100 m drum of 2.5 mm² twin and earth" aria-label="What it is" onChange={(e) => put({ ...x, text: e.target.value })} />
          <NumInput value={x.qty} min={0} title="How many" onChange={(v) => put({ ...x, qty: v ?? 1 })} />
          <select value={x.at} aria-label={`${x.text || 'It'} is`} onChange={(e) => put(movedTo(x, e.target.value as Extra['at'], day))}>
            {EXTRA_AT.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <button type="button" className="icon-btn" aria-label={`Take off ${x.text || 'this line'}`} onClick={() => onChange(list.filter((y) => y.id !== x.id))}>
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={add}>
        <Plus size={16} /> Add something
      </button>
    </div>
  )
}

export function Materials({ rows, t }: { rows: MatRow[]; t: Trade }) {
  const p = useProject()
  const { mutate, toastUndo } = useStore.getState()
  const each = (r: MatRow) => priceOf(t.prices, r)?.cost
  const cost = rows.reduce((a, r) => a + r.qty * (each(r) ?? 0), 0)
  const blank = rows.filter((r) => r.group !== 'connector' && each(r) === undefined).length
  const more = p.extras ?? []
  const toGet = more.filter((x) => x.at === 'order' && x.text.trim()).length
  const csv = () => {
    const lines: (string | number)[][] = [['Section', 'Item', 'Quantity', 'Unit', 'Cost each £', 'Cost £']]
    for (const g of MAT_GROUPS)
      for (const r of rows.filter((x) => x.group === g.id)) {
        const c = each(r)
        lines.push([g.title, r.label, r.qty, g.unit || 'no.', c ?? '', c === undefined ? '' : Math.round(c * r.qty * 100) / 100])
      }
    for (const x of more) if (x.text.trim()) lines.push(['As well', x.text, x.qty, 'no.', '', ''])
    saveCsv(lines, `${safeName(p.name)}-materials.csv`)
  }
  return (
    <>
      {rows.length + more.length > 0 && (
        <div className="card row wrap gap12">
          <div className="grow">
            {cost > 0 ? (
              <>
                <div className="tiny muted">Cost of materials, before mark-up</div>
                <div className="price-big">{money(cost)}</div>
                {blank > 0 && <div className="tiny muted">{blank === 1 ? 'One line has' : `${blank} lines have`} no price yet</div>}
              </>
            ) : rows.length > 0 ? (
              <>
                <b>
                  {rows.length} line{rows.length === 1 ? '' : 's'} from the drawing
                </b>
                <div className="tiny muted">{p.example ? 'What each costs is in your own price list, and is added up here.' : 'Put in what you pay for each, and what they cost is added up here.'}</div>
              </>
            ) : (
              <b>{toGet ? `${toGet} to order` : 'Nothing to order'}</b>
            )}
          </div>
          <div className="paper-do">
            <button className="btn" onClick={() => void sendFile(new Blob([orderWords(p, rows)], { type: 'text/plain' }), `${safeName(p.name)}-order.txt`, `Materials for ${p.name}`)}>
              <Send size={16} /> Send the list
            </button>
            <button className="btn" onClick={csv}>
              <Download size={16} /> Spreadsheet
            </button>
          </div>
        </div>
      )}
      <div className="card col gap12">
        <div>
          <b>{rows.length ? 'Not on the drawing' : 'Materials for this job'}</b>
          <div className="tiny muted">Anything else to order, or that has been used. What is still to order goes on the list you send, and what has been used can go straight on an invoice.</div>
        </div>
        <Extras
          list={more}
          at="order"
          prices={t.prices}
          onChange={(list) => {
            const gone = list.length < more.length
            mutate((d) => void (list.length ? (d.extras = list) : delete d.extras), gone ? undefined : 'extras')
            if (gone) toastUndo('Taken off')
          }}
        />
      </div>
      {rows.length > 0 && (
        <p className="small muted" style={{ margin: 0 }}>
          {p.example ? 'What each costs is from your own price list. On an example it is only shown, so nothing that is tried here changes it.' : 'Type what you pay for each, once, and it is used on every job. The prices are yours alone: they never go in a client’s copy.'}{' '}
          <button className="link" onClick={() => openSettings('prices')}>
            Your whole price list
          </button>
        </p>
      )}
      {MAT_GROUPS.map((g) => {
        const list = rows.filter((r) => r.group === g.id)
        if (!list.length) return null
        return (
          <div key={g.id} className="col gap8">
            <div className="section-title">{g.title}</div>
            <div className="price-list">
              {list.map((r) => {
                const c = each(r)
                return (
                  <div key={r.key} className="price-row">
                    <span className="price-name">{r.label}</span>
                    <span className="price-qty">
                      {r.qty} {g.unit}
                    </span>
                    <label className="price-in">
                      <span>£</span>
                      {p.example ? (
                        <span>{c ?? '—'}</span>
                      ) : (
                        <NumInput
                          value={c}
                          min={0}
                          allowEmpty
                          placeholder={g.unit ? `per ${g.unit}` : 'each'}
                          title={`What you pay for ${r.label}`}
                          onChange={(v) =>
                            setTrade((x) => {
                              x.prices[r.key] = { ...x.prices[r.key], cost: v }
                            })
                          }
                        />
                      )}
                    </label>
                    <span className="price-sum">{c === undefined ? '—' : money(c * r.qty)}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
      {rows.length > 0 && (
        <p className="tiny faint">
          Cable is measured along the drawn runs, with {p.slackPct}% added, or goes by the length typed in for a circuit. Treat it as an estimate and allow for waste and drum sizes.
        </p>
      )}
      {!rows.length && p.circuits.length + p.points.length === 0 && !p.only && (
        <p className="small muted row" style={{ gap: 8 }}>
          <FileText size={16} style={{ flex: '0 0 auto' }} /> Once there are items and circuits on the drawing, everything it takes is counted here.
        </p>
      )}
    </>
  )
}
