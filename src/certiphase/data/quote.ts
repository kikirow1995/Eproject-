// A quote as a PDF, to send to the customer: who it is from and who it is for, what is to be done and what it comes to, until when
// the price holds, and how to say yes to it. It looks as an invoice does.

import { plain as tidy } from '../model/jobs'
import { penceSaid as money } from '../model/money'
import { lineSum, quotePlace, quoteSum, quoteTitle, realLines } from '../model/quote'
import type { Client, Paying, Quote } from '../model/types'
import { full } from '../model/when'
import { calledHere } from './calledHere'
import { rateSaid } from './invoice'
import { paper } from './paper'
import { choicesNow, useCp } from './store'

export async function quotePdf(q: Quote, c: Client | undefined, pay: Paying): Promise<{ blob: Blob; name: string }> {
  const co = choicesNow().company
  const on = await paper(`Quote ${q.number}`)
  const { text, heading } = on
  await on.top(co.name, `Quote ${q.number}`)

  // ── who it is for, and who from ──
  const lines = (...some: (string | undefined)[]) => some.flatMap((s) => (s ?? '').split('\n')).map((s) => s.trim()).filter(Boolean).join('\n')
  const site = quotePlace(q, c)
  const who: [string, string][] = [
    ['Quote for', lines(c?.name, c && tidy(c.contact) !== tidy(c.name) ? c.contact : '', c?.address, c?.postcode)],
    ['From', lines(co.name, co.address, co.phone, co.email, pay.vat_no && `VAT number ${pay.vat_no}`, pay.company_no && `Company number ${pay.company_no}`)],
  ]
  if (site.own && tidy(site.address + site.postcode) !== tidy(`${c?.address ?? ''}${c?.postcode ?? ''}`)) who.splice(1, 0, ['Work to be carried out at', lines(site.address, site.postcode)])
  on.facts(who.filter(([, s]) => s))
  on.y += 3
  on.facts(([['Quote date', full(q.made_on)], ['Valid until', q.until_on ? full(q.until_on) : ''], ['Quote number', q.number], ['Job number', q.job_no]] as [string, string][]).filter(([, s]) => s))
  on.y += 1

  // ── what it is for ──
  heading(quoteTitle(q))
  if (q.about.trim()) text(q.about.trim())
  on.y += 1
  const sum = quoteSum(q)
  const taxed = sum.vat !== 0 || sum.reverse !== 0 || !!pay.vat_no
  const list = realLines(q.lines)
  const many = list.some((l) => Number(l.qty) !== 1)
  on.lines(
    ['Description', ...(many ? ['Quantity', 'Each'] : []), taxed ? 'Before VAT' : 'Amount'],
    list.map((l) => {
      const [words, ...more] = l.words.trim().split('\n')
      return { words: words || (l.pence < 0 ? 'Discount' : 'Work'), more: more.join('\n').trim(), end: [...(many ? [String(Number(l.qty)), money(l.pence)] : []), money(lineSum(l))] }
    }),
    many ? [20, 30, 32] : [38],
  )

  // ── what it comes to ──
  on.sums(
    taxed ? [['Total before VAT', money(sum.net)], ...(sum.vat ? ([[rateSaid(Number(q.vat_rate)), money(sum.vat)]] as [string, string][]) : [])] : [],
    ['Total', money(sum.total)],
  )
  if (sum.reverse) text(`Domestic reverse charge applies: the customer accounts to HMRC for the VAT of ${money(sum.reverse)} (${Number(q.reverse_rate)}%), and it is not included in the total.`, { size: 10 })

  if (q.terms.trim()) {
    heading('Terms')
    text(q.terms.trim(), { size: 10 })
  }
  // ── how to say yes to it ──
  on.room(28)
  heading('To go ahead')
  const ways = [co.phone.trim() && `call ${co.phone.trim()}`, co.email.trim() && `email ${co.email.trim()}`].filter(Boolean).join(' or ')
  text(`${ways ? `Please ${ways}` : 'Please reply to the message that this came with'}, and give the ${q.job_no ? `job number ${q.job_no}` : `quote number ${q.number}`}.${q.until_on ? ` This price is valid until ${full(q.until_on)}.` : ''}`)
  return { blob: on.finish(), name: `${calledHere({ ids: [`q:${q.id}`], sort: 'quote', job_no: useCp.getState().all.jobs[q.job_id ?? '']?.number || q.job_no, on: q.made_on })}.pdf` }
}
