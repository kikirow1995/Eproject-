// How somebody is paid something extra: with their wages, in cash, as a voucher. For a bonus, and for a task that pays by itself.

import { useRef } from 'react'
import { PAID_BY } from '../model/bonus'
import type { Bonus, PaidBy } from '../model/types'
import { Chip, Named, Text } from '../ui/kit'

export type How = Pick<Bonus, 'paid_by' | 'paid_how'>
const ADDED: Record<PaidBy, [label: string, example: string]> = {
  wages: ['Payment details', 'For example, with the wages on the last Friday of the month'],
  bank: ['Payment details', 'For example, within seven days of the end of the month'],
  cash: ['Payment details', 'For example, at the monthly team meeting'],
  voucher: ['Voucher details', 'For example, Screwfix or Amazon'],
  other: ['How it is paid', 'For example, meal for two or an additional day of leave'],
}
/** How whoever earns it is given it. They are shown this. */
export function HowPaid({ value, set: to }: { value: How; set: (v: How) => void }) {
  const [label, example] = ADDED[value.paid_by]
  // what was put about a voucher says nothing about a bank transfer, but is there again if they change back
  const kept = useRef<Partial<Record<PaidBy, string>>>({})
  const pick = (k: PaidBy) => {
    if (k === value.paid_by) return
    kept.current[value.paid_by] = value.paid_how
    to({ paid_by: k, paid_how: kept.current[k] ?? '' })
  }
  return (
    <>
      <Named label="How it is paid">
        <div className="cp-chips" role="group" aria-label="How it is paid">
          {(Object.keys(PAID_BY) as PaidBy[]).map((k) => <Chip key={k} on={k === value.paid_by} press={() => pick(k)}>{PAID_BY[k]}</Chip>)}
        </div>
        {value.paid_by !== 'wages' && <p className="cp-hint">Not included in the payroll total. Bonuses paid outside payroll are usually still taxable, so check with your accountant.</p>}
      </Named>
      <Text label={label} optional={value.paid_by !== 'other'} value={value.paid_how} set={(paid_how) => to({ ...value, paid_how: paid_how.slice(0, 200) })} placeholder={example} />
    </>
  )
}
