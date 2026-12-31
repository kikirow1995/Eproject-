// What somebody is paid for an hour, and what that hour costs the company. Each rate holds from a day, so that a new one
// changes nothing that has been worked already.

import { Plus, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { add, change, del, useCp, useRow } from '../data/store'
import { pounds } from '../model/money'
import { ratesOf } from '../model/rates'
import type { Rate, Staff } from '../model/types'
import { addDays, full, today } from '../model/when'
import { Btn, Field, firstName, Item, Pill, Pounds, Sheet, useSome } from '../ui/kit'
import { DayBox } from '../ui/liveday'
import { close, open, say } from '../ui/nav'

/** The one that holds today: the last to have begun, or the first of them for somebody who has not started yet. */
const holds = (rates: Rate[]): Rate | undefined => rates.filter((r) => r.from_on <= today()).at(-1) ?? rates[0]

/** All that somebody has had, the latest first, and whatever else there is to say about their pay. */
export function Rates({ s, children }: { s: Staff; children?: ReactNode }) {
  const rates = useCp((x) => ratesOf(x.all, s.id))
  const now = holds(rates)
  const [shown, more] = useSome([...rates].reverse(), 4)
  return (
    <>
      {rates.length > 0 && (
        <div className="cp-list">
          {shown.map((r) => (
            <Item key={r.id} press={() => open(<RateForm s={s} was={r} />)}>
              <span className="cp-grow">
                <span className="cp-b">{r.hour_pence > 0 ? `${pounds(r.hour_pence)} an hour` : 'No hourly rate'}</span>
                <span className="cp-2 cp-sm" style={{ display: 'block' }}>From {full(r.from_on)}{r.cost_pence > 0 && `. Costs the business ${pounds(r.cost_pence)}`}</span>
              </span>
              {r === now && rates.length > 1 && <Pill look="good">Current</Pill>}
            </Item>
          ))}
          {more}
        </div>
      )}
      <div className="cp-col" style={{ marginTop: rates.length ? 12 : 0 }}>
        <div><Btn onClick={() => open(<RateForm s={s} />)}><Plus size={16} />{rates.length ? 'New rate' : 'Set rate'}</Btn></div>
        <p className="cp-hint">Payroll and job profits go by the rate on the day the hours were worked.</p>
        {children}
      </div>
    </>
  )
}

function RateForm({ s, was }: { s: Staff; was?: Rate }) {
  const rates = useCp((x) => ratesOf(x.all, s.id))
  const p = useRow('people', s.id)
  const like = was ?? holds(rates)
  // the first holds for all that they have worked, so it is from the day that they started
  const [from, setFrom] = useState(was?.from_on ?? ((!rates.length && p?.started_on) || today()))
  const [hour, setHour] = useState<number | null>(like?.hour_pence || null)
  const [cost, setCost] = useState<number | null>(like?.cost_pence || null)
  // there is one for each day
  const there = rates.find((r) => r.from_on === from && r.id !== was?.id)
  const next = rates.find((r) => r.from_on > from && r.id !== was?.id)
  const about = there
    ? 'There is a rate from this day already. This replaces it.'
    : from < today() && rates.length
      ? `Hours worked ${next ? `from then until ${full(addDays(next.from_on, -1))}` : 'since then'} are counted at this rate.`
      : undefined
  const save = () => {
    const row = { hour_pence: hour ?? 0, cost_pence: cost ?? 0 }
    let back: () => void
    if (was) {
      const undo = change('rates', was.id, { from_on: from, ...row })
      back = () => (undo(), there && add('rates', there))
    } else if (there) back = change('rates', there.id, row)
    else {
      const id = add('rates', { staff_id: s.id, from_on: from, ...row })
      back = () => del('rates', id)
    }
    close()
    say(`Rate for ${firstName(s)} saved`, { name: 'Undo', act: back })
  }
  return (
    <Sheet title={was ? 'Rate' : rates.length ? 'New rate' : 'Set rate'} foot={<Btn as="lead" big disabled={!from || !(hour || cost)} onClick={save}>Save</Btn>}>
      <Field label="Applies from" hint={about}>
        {(id) => <DayBox id={id} value={from} set={setFrom} />}
      </Field>
      <div className="cp-two half">
        <Pounds label="Hourly rate" value={hour} set={setHour} />
        <Pounds label="Cost to the business" value={cost} set={setCost} />
      </div>
      <p className="cp-hint">The cost is what an hour comes to with employer costs. It is used to work out what each job makes.</p>
      {was && <Btn as="bad" onClick={() => (del('rates', was.id), close(), say('Rate deleted', { name: 'Undo', act: () => add('rates', was) }))}><Trash2 size={16} />Delete rate</Btn>}
    </Sheet>
  )
}
