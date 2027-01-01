// The electrician's own price list, all of it in one place: found by typing, filled in once and used on every job, and
// taken out to a spreadsheet and brought back.

import { Download, Plus, Trash2, Upload } from 'lucide-react'
import { Fragment, useMemo, useRef, useState } from 'react'
import { saveCsv } from '../model/actions'
import { findLines, LIST_GROUPS, listCsv, listLines, ownKey, pricesInFile, type ListLine } from '../model/pricelist'
import { useStore } from '../model/store'
import type { Price, Trade } from '../model/types'
import { Chips, FindBox, Some } from '../ui/Arrange'
import { NumInput } from '../ui/kit'
import { trade as tradeNow, setTrade } from './papers'
import './work.css'

type Show = 'priced' | 'all' | 'blank'
const NONE: Trade['prices'] = {}
const st = () => useStore.getState()

/** A figure put in for something, or taken out again. */
const put = (l: ListLine, more: Price) =>
  setTrade((t) => {
    const next = { ...t.prices[l.key], ...more }
    // with nothing left to say about it, it is as if it had never been touched
    if (next.cost === undefined && next.mins === undefined && l.group !== 'own') delete t.prices[l.key]
    else t.prices[l.key] = next
  })

async function bringIn(file: File): Promise<void> {
  const got = await pricesInFile(await file.arrayBuffer()).catch(() => undefined)
  if (!got) return st().toast('No prices were found in that file. It needs one column for what each thing is, headed Item or Description, and one headed Price or Cost. Excel and CSV files can both be read.', 9000)
  const n = got.known + got.own
  st().changeSettings(`${n} price${n === 1 ? '' : 's'} brought in${got.own ? `, ${got.own === n ? 'all' : got.own} of them kept as your own` : ''}`, (s) => {
    s.trade = tradeNow()
    s.trade.prices = { ...s.trade.prices }
    for (const [k, x] of Object.entries(got.prices)) s.trade.prices[k] = { ...s.trade.prices[k], ...x }
  })
}

export function PriceList() {
  const prices = useStore((s) => s.settings.trade?.prices ?? NONE)
  const all = useMemo(() => listLines(prices), [prices])
  const has = (l: ListLine) => l.cost !== undefined || l.group === 'own'
  const priced = all.filter(has).length
  const [typed, setTyped] = useState('')
  const [show, setShow] = useState<Show>(priced ? 'priced' : 'all')
  const file = useRef<HTMLInputElement>(null)
  const words = typed.trim()
  // which ones are in the list is settled when it is asked for: a line does not go from under the finger as its price is typed
  const keys = useMemo(
    () => new Set((words ? findLines(all, words) : all.filter((l) => show === 'all' || has(l) === (show === 'priced'))).map((l) => l.key)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [words, show, all.length],
  )
  const lines = all.filter((l) => keys.has(l.key))
  const own = ownKey(words)
  const add = () => {
    setTrade((t) => void (t.prices[own] = {}))
    setTyped(words)
  }
  const row = (l: ListLine, i: number, some: readonly ListLine[]) => (
    <Fragment key={l.key}>
      {l.group !== some[i - 1]?.group && <div className="price-of">{LIST_GROUPS.find((g) => g.id === l.group)!.title}</div>}
      <div className="price-row mine">
        <span className="price-name">{l.label}</span>
        <label className="price-in">
          <span>£</span>
          <NumInput value={l.cost} min={0} allowEmpty placeholder={l.metre ? 'per m' : 'each'} title={`What you pay for ${l.label}`} onChange={(cost) => put(l, { cost })} />
        </label>
        <label className={`price-in ${l.guess ? 'guess' : ''}`}>
          <NumInput value={l.mins} min={0} title={`Minutes to fit one ${l.label}${l.guess ? ' (a guess)' : ''}`} onChange={(mins) => put(l, { mins })} />
          <span>min</span>
        </label>
        {l.group === 'own' ? (
          <button className="icon-btn" aria-label={`Take ${l.label} off the list`} title="Take it off the list" onClick={() => st().changeSettings(`${l.label} taken off your price list`, (s) => void delete s.trade?.prices[l.key])}>
            <Trash2 size={16} />
          </button>
        ) : (
          <span />
        )}
      </div>
    </Fragment>
  )
  return (
    <div className="col gap12">
      <p className="small muted">What you pay for each thing, and how long one takes to fit. It is used for every quote, and it is yours alone: it never goes in anything a client sees.</p>
      <FindBox value={typed} onChange={setTyped} placeholder="Downlight, 2.5 mm², RCBO…" label="Find something in your price list" />
      {!words && (
        <Chips<Show>
          label="Which to show"
          value={show}
          onChange={setShow}
          all={[
            { id: 'all', label: 'Everything', n: all.length },
            { id: 'priced', label: 'With a price', n: priced },
            { id: 'blank', label: 'No price yet', n: all.length - priced },
          ]}
        />
      )}
      {words && !all.some((l) => l.label.toLowerCase() === words.toLowerCase()) && (
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={add}>
          <Plus size={16} /> Add “{words}” as one of your own
        </button>
      )}
      {lines.length > 0 && (
        <div className="price-list">
          <Some rows={lines} first={30} every={`${words}:${show}`}>
            {(some) => some.map(row)}
          </Some>
        </div>
      )}
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn" onClick={() => file.current?.click()}>
          <Upload size={16} /> Bring in prices
        </button>
        <button className="btn" title="Save the list as a spreadsheet" onClick={() => saveCsv(listCsv(all), 'price-list.csv')}>
          <Download size={16} /> Spreadsheet
        </button>
        <input
          ref={file}
          type="file"
          accept=".xlsx,.csv,.tsv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-label="A file of prices"
          className="hide"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void bringIn(f)
          }}
        />
        <span className="tiny muted grow" style={{ minWidth: 200 }}>
          From Excel or a CSV file, such as your wholesaler’s list. Anything the app does not know by name is kept as your own, and offered as you type a line on a quote.
        </span>
      </div>
    </div>
  )
}
