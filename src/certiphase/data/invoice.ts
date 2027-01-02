// An invoice as a PDF, to send to the customer: who it is from and who it is for, what it is for and what it comes to, what has been
// paid of it, and how to pay the rest. It shows what an invoice has to by law, with the VAT told apart where there is any.

import { bankLines, type Invoice, saysHow, toldOn } from '../model/invoice'
import { clientOf, placeOf, plain as tidy } from '../model/jobs'
import { penceSaid as money } from '../model/money'
import type { Day, Paying } from '../model/types'
import { dayOf, full, span } from '../model/when'
import { paper } from './paper'
import { choicesNow, useCp } from './store'

export const rateSaid = (rate: number | undefined): string => (rate === undefined ? 'VAT' : `VAT at ${rate}%`)

/** `whole`: with the days, the hours and the materials that it is made up of, where those are known. */
export async function invoicePdf(x: Invoice, pay: Paying, whole = false): Promise<{ blob: Blob; name: string }> {
  const { all } = useCp.getState()
  const j = all.jobs[x.job]
  const c = clientOf(j, all.clients)
  const co = choicesNow().company
  const number = x.number || j.number
  const on = await paper(`Invoice ${number}`)
  const { text, heading, table } = on
  await on.top(co.name, `Invoice ${number}`)

  // ── who it is for, and who from ──
  const site = placeOf(j, c)
  const lines = (...some: (string | undefined)[]) => some.flatMap((s) => (s ?? '').split('\n')).map((s) => s.trim()).filter(Boolean).join('\n')
  const at = lines(j.site, site.address, site.postcode)
  const who: [string, string][] = [
    ['Invoice to', lines(c?.name, c && tidy(c.contact) !== tidy(c.name) ? c.contact : '', c?.address, c?.postcode)],
    ['From', lines(co.name, co.address, co.phone, co.email, pay.vat_no && `VAT number ${pay.vat_no}`, pay.company_no && `Company number ${pay.company_no}`)],
  ]
  // said once, where the work was done at their own address
  if (at && (j.site || (site.own && tidy(site.address + site.postcode) !== tidy(`${c?.address ?? ''}${c?.postcode ?? ''}`)))) who.splice(1, 0, ['Work carried out at', at])
  on.facts(who.filter(([, s]) => s))
  on.y += 3

  // ── which one it is, and when ──
  const days = x.charge ? toldOn(all, all.charges[x.charge]) : undefined
  const when = (a: Day, b: Day) => (a === b ? full(a) : `${full(a)} to ${full(b)}`)
  const did = days ? when(days[0].day, days.at(-1)!.day) : !x.charge && j.finished_at ? full(dayOf(j.finished_at)) : ''
  on.facts(
    (
      [
        ['Invoice date', full(x.on)],
        ['Payment due', x.settled ? '' : full(x.due)],
        ['Job number', number === j.number ? '' : j.number],
        ['Your order number', all.money[j.id]?.po_number ?? ''],
        [days ? 'Work carried out' : 'Work completed', did],
      ] as [string, string][]
    ).filter(([, s]) => s),
  )
  on.y += 1

  // ── what it is for ──
  heading('What this is for')
  if (x.charge) text(x.words)
  const taxed = x.vat !== 0 || !!x.reverse || !!pay.vat_no
  on.lines(['Description', taxed ? 'Before VAT' : 'Amount'], x.lines.map((l) => ({ words: l.words, more: l.more, end: [money(l.pence)] })), [38])

  // ── what it comes to ──
  const sums: [string, string][] = [
    ...(taxed ? ([['Total before VAT', money(x.net)], ...(x.reverse ? [] : [[rateSaid(x.rate), money(x.vat)]])] as [string, string][]) : []),
    ['Total', money(x.total)],
    ...(x.paid > 0 ? ([['Paid', `-${money(x.paid)}`]] as [string, string][]) : []),
  ]
  on.sums(sums, [x.settled ? 'Paid in full' : 'Amount due', money(x.left)])
  if (x.reverse) text(`Domestic reverse charge applies: the customer accounts to HMRC for the VAT of ${money(x.reverse.pence)} (${x.reverse.rate}%), and it is not included in the amount due.`, { size: 10 })

  // ── how to pay it ──
  if (x.settled) text('This invoice has been paid in full. Thank you.')
  else {
    on.room(saysHow(pay) ? 48 : 22)
    heading('How to pay')
    text(`Please pay ${money(x.left)} by ${full(x.due)}.`)
    const bank = pay.account.trim() ? bankLines(pay) : []
    if (bank.length) on.facts([...bank, ['Reference', number]])
    if (bank.length) on.y += 3
    if (pay.words.trim()) text(pay.words.trim())
  }

  // ── what it is made up of ──
  if (whole && days) {
    const time = days.filter((t) => t.mins)
    if (time.length) table('Time', ['Date', 'Hours', taxed ? 'Before VAT' : 'Amount'], time.map((t) => [full(t.day), span(t.mins / 60), money(t.labour)]), [2], [60])
    const used = days.flatMap((t) => t.materials.map((m) => [full(t.day), m.name, m.qty, money(m.pence)]))
    if (used.length) table('Materials', ['Date', 'Item', 'Quantity', taxed ? 'Before VAT' : 'Amount'], used, [3], [32])
  }
  const named = [`Invoice ${number}`, co.name].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]+/g, '-')
  return { blob: on.finish(), name: `${named}.pdf` }
}
