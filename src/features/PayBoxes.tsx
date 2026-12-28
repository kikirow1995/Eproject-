// How an invoice is to be paid: the account the money goes to, each part of it in a box of its own so that it can be read off
// and typed in, and anything else there is to say. Typed once, it is on every invoice.

import { neatSort, type Pay } from '../model/quote'
import type { Bank } from '../model/types'
import { Field, Text } from '../ui/kit'

export function PayBoxes({ value, onChange }: { value: Pay; onChange: (fn: (x: Pay) => void) => void }) {
  const set = (k: keyof Bank, v: string) =>
    onChange((x) => {
      x.bank = { ...x.bank, [k]: v }
      if (!v) delete x.bank[k]
      if (!Object.keys(x.bank).length) delete x.bank
    })
  const { bank } = value
  return (
    <div className="grid c2">
      <Text label="Account name" value={bank?.name} placeholder="Name on it" onChange={(v) => set('name', v)} />
      <Text label="Bank" value={bank?.at} placeholder="Optional" onChange={(v) => set('at', v)} />
      <Field label="Sort code">
        <input inputMode="numeric" autoComplete="off" value={bank?.sort ?? ''} placeholder="00-00-00" onChange={(e) => set('sort', e.target.value)} onBlur={(e) => bank?.sort && neatSort(e.target.value) !== bank.sort && set('sort', neatSort(e.target.value))} />
      </Field>
      <Field label="Account number">
        <input inputMode="numeric" autoComplete="off" value={bank?.account ?? ''} placeholder="00000000" onChange={(e) => set('account', e.target.value)} />
      </Field>
      <Text label="Anything else about paying" className="span2" area rows={2} value={value.payTo} placeholder="Such as: cash or card on the day, or cheques made out to…" onChange={(v) => onChange((x) => void (x.payTo = v))} />
    </div>
  )
}
