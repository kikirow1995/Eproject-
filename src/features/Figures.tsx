// Everything the price on a quote or an invoice is made of, what is said about it, and who it is for.

import { Check, Plus, Trash2, Undo2 } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { inOneLine, isSamePlace } from '../model/address'
import { MAT_GROUPS } from '../model/materials'
import { circuitRef } from '../model/ops'
import { paperIn, type PaperKind } from '../model/papers'
import { chargeFor, costOf } from '../model/pricelist'
import { localToday } from '../model/progress'
import { byOthers, goesOn, included, money, newLine, recount, tradeOf, usualMins, workedOut, type Sums } from '../model/quote'
import { useProject, useStore } from '../model/store'
import type { Project, Quote, Trade } from '../model/types'
import { useCompany } from '../ui/Company'
import { Field, Fold, Num, NumInput, Select, Text, Toggle } from '../ui/kit'
import { countFrom, fromOf, hasPlaces, type From } from '../model/quotefor'
import { JobWho } from './JobBoxes'
import { openSettings } from './jobs'
import { PriceNames } from './Materials'
import { setTrade } from './papers'
import { Shown } from './Shown'
import './work.css'

const act = () => useStore.getState()

/** Change the one on the screen. */
export const edit = (fn: (q: Quote, job: Project) => void, key?: string) => {
  const id = act().ui.paperId
  act().mutate((d) => {
    const q = paperIn(d, id)
    if (q) fn(q, d)
  }, key && `quote:${id ?? ''}:${key}`)
}
/** The same, for a change to what is counted in it. */
const counted = (fn: (q: Quote, job: Project) => void) =>
  edit((q, job) => {
    fn(q, job)
    recount(act().project!, q, tradeOf(act().settings).prices)
  })

/** What this one does differently from the electrician's usual, and a way to make it the usual, or go back to it. */
function Usual({ q, t }: { q: Quote; t: Trade }) {
  const p = useProject()
  // somebody else's usual is not one's own, nor is what an example has, and a deposit has only what it needs
  if (byOthers(p, q) || q.part || p.example) return null
  const odd = [
    q.rate !== t.rate && `${money(q.rate)} an hour`,
    q.markup !== t.markup && `${q.markup}% mark-up`,
    (q.vat !== t.vat || !!q.reverse !== !!t.reverse) && (q.vat === undefined ? 'no VAT' : q.reverse ? 'reverse charge' : `VAT at ${q.vat}%`),
    q.detail !== t.detail && 'how the price is shown',
    q.terms !== t.terms && 'the terms',
    !q.sent && q.validDays !== t.validDays && `good for ${q.validDays} days`,
  ].filter(Boolean)
  if (!odd.length) return null
  const [last, rest] = [odd[odd.length - 1], odd.slice(0, -1)]
  return (
    <div className="note-line soft">
      <span>
        Only on this one: {rest.length ? `${rest.join(', ')} and ${last}` : last}.
      </span>
      <button
        className="btn sm"
        onClick={() =>
          act().changeSettings('These are now your usual for every new one', (s) => {
            const x = (s.trade = tradeOf(s))
            Object.assign(x, { rate: q.rate, markup: q.markup, detail: q.detail, terms: q.terms, ...(q.sent ? {} : { validDays: q.validDays }) })
            if (q.vat === undefined) delete x.vat
            else x.vat = q.vat
            if (q.reverse) x.reverse = true
            else delete x.reverse
          })
        }
      >
        <Check size={15} /> Use for every new one
      </button>
      <button
        className="btn sm ghost"
        onClick={() => {
          edit((d) => {
            Object.assign(d, { rate: t.rate, markup: t.markup, detail: t.detail, terms: t.terms, ...(d.sent ? {} : { validDays: t.validDays }) })
            if (t.vat === undefined) delete d.vat
            else d.vat = t.vat
            if (t.reverse) d.reverse = true
            else delete d.reverse
          })
          act().toastUndo('Back to your usual')
        }}
      >
        <Undo2 size={15} /> Back to my usual
      </button>
    </div>
  )
}

/** What is typed in to charge for. Something with a price in the price list brings its price with it. */
function Lines({ q, t, alone, hint }: { q: Quote; t: Trade; alone: boolean; hint?: ReactNode }) {
  const names = useId()
  return (
    <div className="card col gap12">
      <div className="section-title">{q.part ? 'What it is for' : alone ? 'What you are charging for' : 'Anything else to charge for'}</div>
      <PriceNames id={names} prices={t.prices} />
      {q.lines.map((l) => (
        <div key={l.id} className="extra-row">
          <input
            value={l.text}
            list={names}
            placeholder="Such as: making good, skip, parking, certificate"
            aria-label="What it is"
            onChange={(e) =>
              edit((d) => {
                const x = d.lines.find((y) => y.id === l.id)!
                x.text = e.target.value
                const cost = x.price ? undefined : costOf(t.prices, x.text)
                if (cost) x.price = chargeFor(cost, d.markup)
              }, `lt${l.id}`)
            }
          />
          <NumInput value={l.qty} title="How many" onChange={(v) => edit((d) => void (d.lines.find((x) => x.id === l.id)!.qty = v ?? 0), `lq${l.id}`)} />
          <label className="price-in">
            <span>£</span>
            <NumInput value={l.price} title="Price each" onChange={(v) => edit((d) => void (d.lines.find((x) => x.id === l.id)!.price = v ?? 0), `lp${l.id}`)} />
          </label>
          <button
            className="icon-btn"
            aria-label="Remove this line"
            onClick={() => {
              edit((d) => void (d.lines = d.lines.filter((x) => x.id !== l.id)))
              act().toastUndo('Line removed')
            }}
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <div>
        <button className={`btn ${alone && !q.lines.length ? 'primary' : ''}`} onClick={() => edit((d) => void d.lines.push(newLine()))}>
          <Plus size={16} /> Add a line
        </button>
      </div>
      {hint}
    </div>
  )
}

function Vat({ q }: { q: Quote }) {
  return (
    <>
      <Select
        label="VAT"
        value={q.vat === undefined ? 'none' : q.reverse ? 'reverse' : 'vat'}
        options={[
          { value: 'none', label: 'Not VAT registered' },
          { value: 'vat', label: 'Add VAT' },
          { value: 'reverse', label: 'Reverse charge (working for another builder)' },
        ]}
        onChange={(v) =>
          edit((d) => {
            if (v === 'none') delete d.vat
            else d.vat ??= 20
            if (v === 'reverse') d.reverse = true
            else delete d.reverse
          })
        }
      />
      {q.vat !== undefined && <Num label="VAT rate" unit="%" value={q.vat} min={0} required onChange={(v) => edit((d) => void (d.vat = v ?? 0), 'vat')} />}
    </>
  )
}

/** Everything the price is made of, and what is said about it. The same for a quote and for an invoice. */
export function Figures({ q, sum, t, kind }: { q: Quote; sum: Sums; t: Trade; kind: PaperKind }) {
  const p = useProject()
  // there is something to count, or somewhere to show what is to be done
  const drawn = p.only !== 'paper' && (p.circuits.length > 0 || hasPlaces(p))
  const both = <K extends 'rate' | 'markup' | 'detail' | 'terms' | 'validDays'>(k: K, v: Quote[K]) => edit((d) => void ((d as Pick<Quote, K>)[k] = v), k)
  // with nothing counted, what is typed in is all there is to it, so that comes first
  const typed = !sum.rows.length
  if (q.part)
    return (
      <>
        <Lines q={q} t={t} alone hint={<div className="tiny muted">It is taken off the last invoice for the quote, so that all of them together come to what was quoted.</div>} />
        <Says q={q} sum={sum} t={t} kind={kind} />
        <WhoFor />
      </>
    )
  const lines = <Lines q={q} t={t} alone={typed} hint={typed && <div className="tiny muted">Put a price on each line, or add your hours below, or both.</div>} />
  const boxes = (
    <div className="grid c2">
      <Num
        label="Hours to charge"
        value={q.hours}
        min={0}
        placeholder={typed ? 'None' : `${Math.ceil(sum.autoHours * 2 - 1e-6) / 2} worked out`}
        hint={typed ? 'Leave empty if your lines have the labour in them' : 'Leave empty to use the time worked out from the list below'}
        onChange={(v) => edit((d) => void (v === undefined ? delete d.hours : (d.hours = v)), 'hours')}
      />
      <Num label="Labour, an hour" unit="£" value={q.rate} min={0} required onChange={(v) => both('rate', v ?? 0)} />
      {!typed && <Num label="Mark-up on materials" unit="%" value={q.markup} min={0} required onChange={(v) => both('markup', v ?? 0)} />}
      <Num label="Discount" unit="£" value={q.discount} min={0} onChange={(v) => edit((d) => void (v ? (d.discount = v) : delete d.discount), 'disc')} />
      <Vat q={q} />
    </div>
  )
  return (
    <>
      {(drawn || q.proposes) && (
        <div className="card col gap12" data-tour="price-from">
          <Select<From>
            label="What the price is worked out from"
            value={fromOf(q)}
            options={[
              { value: 'all', label: 'What is on the drawing' },
              { value: 'shown', label: 'Work I propose in 3D' },
              { value: 'typed', label: 'Only what I type in' },
            ]}
            onChange={(v) => {
              counted((d, job) => countFrom(job, d, v))
              act().toastUndo({ all: 'Priced from the drawing', shown: 'Priced from the work you propose', typed: 'Only what you type in' }[v])
            }}
          />
          {q.proposes && !q.plain && <Shown q={q} />}
        </div>
      )}

      {typed && lines}
      <div className="card col gap12">
        <div className="section-title">What it comes to</div>
        <div className="sum-list">
          {sum.cost > 0 && <SumRow name="Materials at cost" value={sum.cost} />}
          {sum.cost > 0 && <SumRow name={`Mark-up, ${q.markup}%`} value={sum.materials - sum.cost} />}
          {(sum.labour !== 0 || !typed) && <SumRow name={`Labour, ${sum.hours} hour${sum.hours === 1 ? '' : 's'} at ${money(q.rate)}`} value={sum.labour} />}
          {sum.extras !== 0 && <SumRow name={typed ? 'Your lines' : 'Added by you'} value={sum.extras} />}
          {sum.discount > 0 && <SumRow name="Discount" value={-sum.discount} />}
          <SumRow name={q.vat === undefined ? 'Total' : 'Total before VAT'} value={sum.net} bold />
          {sum.cost > 0 && <SumRow name="Left for you after paying for materials" value={sum.margin} quiet />}
        </div>
        {typed ? (
          boxes
        ) : (
          <Fold title="Change the hours, rate, mark-up or VAT" say={[q.discount ? `${money(q.discount)} discount` : '', q.vat === undefined ? 'No VAT' : q.reverse ? 'Reverse charge' : `VAT at ${q.vat}%`].filter(Boolean).join(' · ')}>
            {boxes}
          </Fold>
        )}
      </div>

      {!typed && lines}

      <Usual q={q} t={t} />

      {(!typed || q.covers) && (
        <div className="card col gap12">
          <Fold title="What is in the price" say={`${sum.rows.filter((r) => !r.off).length} of ${sum.rows.length} lines · take things out, change how many, set the time to fit each`}>
            <InPrice q={q} sum={sum} />
          </Fold>
        </div>
      )}

      <Says q={q} sum={sum} t={t} kind={kind} />
      <WhoFor />
    </>
  )
}

/** Every line that was counted: whether it is in, how many, and how long one takes to fit. */
function InPrice({ q, sum }: { q: Quote; sum: Sums }) {
  const p = useProject()
  const qty = (r: Sums['rows'][number], v: number | undefined) =>
    edit((d) => {
      d.qty = { ...d.qty }
      if (v === undefined || v === r.counted) delete d.qty[r.key]
      else d.qty[r.key] = v
      if (!Object.keys(d.qty).length) delete d.qty
    }, `qty${r.key}`)
  return (
    <>
      {!q.proposes && <Covers q={q} />}
      <p className="small muted" style={{ margin: 0 }}>
        {p.example ? 'The minutes are a rough guess, or your own figures. On an example they are only shown, so nothing that is tried here changes them.' : 'The minutes are a rough guess to start you off. Change one and your own figure is used from then on, for every build.'}
      </p>
      {MAT_GROUPS.map((g) => {
        const list = sum.rows.filter((r) => r.group === g.id)
        if (!list.length) return null
        return (
          <div key={g.id} className="col gap8">
            <div className="section-title">{g.title}</div>
            <div className="price-list">
              {list.map((r) => (
                <div key={r.key} className={`price-row fit ${r.off ? 'off' : ''}`}>
                  <label className="price-name tick">
                    <input
                      type="checkbox"
                      checked={!r.off}
                      onChange={() =>
                        edit((d) => {
                          const s = new Set(d.skip)
                          if (!s.delete(r.key)) s.add(r.key)
                          if (s.size) d.skip = [...s]
                          else delete d.skip
                        })
                      }
                    />
                    {r.label}
                  </label>
                  <label className="price-in">
                    <NumInput value={r.qty} min={0} title={`How many: ${r.counted} counted`} onChange={(v) => qty(r, v)} />
                    <span>{g.unit || 'off'}</span>
                  </label>
                  <label className={`price-in ${r.guess ? 'guess' : ''}`}>
                    {p.example ? (
                      <span>{r.mins}</span>
                    ) : (
                      <NumInput
                        value={r.mins}
                        min={0}
                        title={`Minutes to fit one${r.guess ? ' (a guess)' : ''}`}
                        onChange={(v) => {
                          const mins = v ?? usualMins(r)
                          setTrade((x) => void (x.prices[r.key] = { ...x.prices[r.key], mins }))
                          // one that no longer goes by the price list has a figure of its own
                          edit((d) => {
                            const own = d.held?.rows.find((x) => x.key === r.key)
                            if (own) {
                              own.mins = mins
                              delete own.guess
                            } else if (d.held && byOthers(p, q)) d.held.rows.push({ key: r.key, group: r.group, label: r.label, ...(r.kind ? { kind: r.kind } : {}), qty: r.counted, mins })
                          }, `mins${r.key}`)
                        }}
                      />
                    )}
                    <span>min</span>
                  </label>
                  <span className="price-sum">{r.off ? 'left out' : money(r.materials + r.labour)}</span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}

/** The words on it, and how much of the price is shown. */
function Says({ q, sum, t, kind }: { q: Quote; sum: Sums; t: Trade; kind: PaperKind }) {
  const p = useProject()
  const company = useCompany().name.trim()
  const quote = kind === 'quote'
  const worked = workedOut(p, q, sum)
  const words = included(p, q, sum)
  return (
    <div className="card col gap12">
      <div className="section-title">What the client sees</div>
      <Text label="What it is for" value={q.title} placeholder={p.name} onChange={(v) => edit((d) => void (v ? (d.title = v) : delete d.title), 'title')} />
      {!q.part && (
        <Select
          label="How the price is shown"
          value={q.detail}
          options={[
            { value: 'total', label: 'One price for the job' },
            { value: 'sections', label: 'Labour and materials separately' },
            { value: 'lines', label: 'Every line, with its price' },
          ]}
          onChange={(v) => edit((d) => void (d.detail = v), 'detail')}
        />
      )}
      <Text label="The work" area rows={3} value={q.intro} placeholder="Such as: rewire the ground floor, new consumer unit, test and certify." onChange={(v) => edit((d) => void (v ? (d.intro = v) : delete d.intro), 'intro')} />
      {(worked || q.includes !== undefined) && (
        <div className="col gap4">
          <Text
            label="What is included, worked out from the drawing"
            area
            rows={Math.min(10, Math.max(3, words.split('\n').length + 1))}
            value={words}
            onChange={(v) => edit((d) => void (v === worked ? delete d.includes : (d.includes = v)), 'includes')}
          />
          {q.includes !== undefined && (
            <button
              className="link"
              style={{ alignSelf: 'flex-start', padding: '6px 0' }}
              onClick={() => {
                edit((d) => void delete d.includes)
                act().toastUndo('Back to the words worked out from the drawing')
              }}
            >
              Put back the words from the drawing
            </button>
          )}
        </div>
      )}
      {quote && q.proposes && !q.plain && (
        <Toggle
          label="With a drawing that shows where it goes"
          checked={!q.noDrawing}
          onChange={(v) => edit((d) => void (v ? delete d.noDrawing : (d.noDrawing = true)))}
        />
      )}
      {quote && <Text label="Not included" area rows={2} value={q.excludes} placeholder="Such as: making good, decorating, light fittings." onChange={(v) => edit((d) => void (v ? (d.excludes = v) : delete d.excludes), 'exc')} />}
      <Text label="Terms" area rows={2} value={q.terms} placeholder="Such as: 30% deposit, the rest on completion." onChange={(v) => edit((d) => void (d.terms = v), 'terms')} />
      {(quote || (q.vat !== undefined && !byOthers(p, q) && !p.example)) && (
        <div className="grid c2">
          {quote && (
            <>
              <DateBox value={goesOn(q, 'quote', localToday()).date} own={!!q.dated || !!q.sent} onChange={(v) => edit((d) => void Object.assign(d, { date: v, dated: true }), 'date')} />
              <Num label="Good for" unit="days" value={q.validDays} min={1} required onChange={(v) => edit((d) => void (d.validDays = v ?? 30), 'validDays')} />
              <Text label="Quote number" value={q.number} onChange={(v) => edit((d) => void (d.number = v), 'no')} />
            </>
          )}
          {q.vat !== undefined && !byOthers(p, q) && !p.example && <Text label="Your VAT number" value={t.vatNo} onChange={(v) => setTrade((d) => void (d.vatNo = v))} />}
        </div>
      )}
      {!company && (
        <div className="tiny muted">
          Your name, address and logo go at the top, and are not filled in yet.{' '}
          <button className="link" style={{ padding: '6px 0' }} onClick={() => openSettings('company')}>
            Fill them in
          </button>
        </div>
      )}
    </div>
  )
}

/** The date on it. Until it goes that is the day it goes, unless one is put in here. */
export function DateBox({ value, own, onChange }: { value: string; own: boolean; onChange: (v: string) => void }) {
  return (
    <Field label="Date" hint={!own && 'The day you send it, unless you put one in'}>
      <input type="date" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </Field>
  )
}

/** Who it is for and where the work is, to be put right from here: the same boxes as in the job's details. */
function WhoFor() {
  const p = useProject()
  const c = p.client
  const site = { address: p.siteAddress, postcode: p.sitePostcode }
  const at = isSamePlace(site, c) ? '' : inOneLine(p.siteAddress, p.sitePostcode)
  const say = [c.name, c.email, inOneLine(c.address, c.postcode), at && (inOneLine(c.address, c.postcode) ? `the work is at ${at}` : at)]
  return (
    <div className="card col gap12">
      <Fold title="Who it is for, and where" say={say.map((x) => x.trim()).filter(Boolean).join(' · ') || 'Nobody yet. Add their name and address.'} start={!c.name.trim()}>
        <JobWho p={p} />
      </Fold>
    </div>
  )
}

function SumRow({ name, value, bold, quiet }: { name: string; value: number; bold?: boolean; quiet?: boolean }) {
  return (
    <div className={`sum-row ${bold ? 'bold' : ''} ${quiet ? 'quiet' : ''}`}>
      <span>{name}</span>
      <span>{money(value)}</span>
    </div>
  )
}

/** The whole job, or some of its circuits: an addition, or a price for one part of the work. */
function Covers({ q }: { q: Quote }) {
  const p = useProject()
  const on = new Set(q.covers)
  return (
    <div className="col gap8">
      <Toggle label="The whole job" checked={!q.covers} onChange={(v) => counted((d) => void (v ? delete d.covers : (d.covers = p.circuits.map((c) => c.id))))} />
      {q.covers && (
        <div className="cover-list">
          {p.circuits.map((c) => (
            <button
              key={c.id}
              className={`cover ${on.has(c.id) ? 'on' : ''}`}
              aria-pressed={on.has(c.id)}
              onClick={() =>
                counted((d) => {
                  const s = new Set(d.covers)
                  if (!s.delete(c.id)) s.add(c.id)
                  d.covers = p.circuits.filter((x) => s.has(x.id)).map((x) => x.id)
                })
              }
            >
              <i style={{ background: c.color }} />
              <span className="ellipsis">
                {circuitRef(p, c)} {c.name}
              </span>
              {on.has(c.id) && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
      {q.covers && <div className="tiny muted">Boards are part of the whole job, so they are left out of a price for some of the circuits. Add one as a line of its own if you are changing it.</div>}
    </div>
  )
}
