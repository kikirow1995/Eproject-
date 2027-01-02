// How the company is paid, as it is put on every invoice. What has been typed in EProject is there already, until it is changed here.

import { putChoices, useChoices } from '../data/store'
import { payingThere } from '../data/usual'
import { neatSort, PAYING, payOf } from '../model/invoice'
import type { Paying } from '../model/types'
import { Field, Live, Stepper } from './kit'

const figures = (s: string) => s.replace(/\D/g, '').length

export function PayBoxes() {
  const c = useChoices()
  const theirs = payingThere()
  const pay = payOf(c, theirs)
  // what is the same as it is in EProject goes with it when it is changed there
  const put = (k: keyof Paying, v: string | number) =>
    putChoices((now) => {
      const { [k]: _was, ...rest } = now.pay ?? {}
      return { pay: v === (theirs?.[k] ?? PAYING[k]) ? rest : { ...rest, [k]: v } }
    })
  const from = !!theirs && (Object.keys(theirs) as (keyof Paying)[]).some((k) => theirs[k] && theirs[k] !== PAYING[k] && c.pay?.[k] === undefined)
  const sort = pay.sort.trim() && figures(pay.sort) !== 6 ? 'A UK sort code has 6 digits.' : undefined
  const account = pay.account.trim() && figures(pay.account) !== 8 ? 'A UK account number has 8 digits.' : undefined
  const box = (label: string, k: Exclude<keyof Paying, 'days'>, more: { hint?: string; bad?: string; inputMode?: 'numeric'; autoCapitalize?: string; neat?: (v: string) => string } = {}) => {
    const { hint, bad, ...rest } = more
    return <Field label={label} hint={hint} bad={bad}>{(id) => <Live id={id} {...rest} value={pay[k]} save={(v) => put(k, v.slice(0, k === 'words' ? 1000 : 120))} />}</Field>
  }
  return (
    <div className="cp-col">
      {from && <p className="cp-hint">Taken from EProject until you change it here.</p>}
      <div className="cp-two">{box('Account name', 'name')}{box('Bank', 'bank')}</div>
      <div className="cp-two">{box('Sort code', 'sort', { inputMode: 'numeric', neat: neatSort, bad: sort })}{box('Account number', 'account', { inputMode: 'numeric', bad: account })}</div>
      <Field label="Days to pay" hint="How long after its date an invoice is due. A client who was given longer last time is given the same again.">{() => <Stepper label="Days to pay" value={pay.days} max={365} show={(v) => (v === 1 ? '1 day' : `${v} days`)} set={(days) => put('days', days)} />}</Field>
      <div className="cp-two">{box('VAT number', 'vat_no', { hint: 'Needed on an invoice with VAT.', autoCapitalize: 'characters' })}{box('Company number', 'company_no', { hint: 'If you are a limited company.' })}</div>
      <label className="cp-field">
        <span className="cp-label">Other ways to pay<span className="cp-3">Optional</span></span>
        <Live area value={pay.words} save={(v) => put('words', v.slice(0, 1000))} placeholder="For example, where to send a cheque" />
      </label>
    </div>
  )
}
