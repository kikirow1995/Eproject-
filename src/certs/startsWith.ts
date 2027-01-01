// What a certificate has in it before anybody has typed a word, and where each of those comes from: the job, your own
// details, the last one of its kind, and the answers that nearly every one of them gives. It is said on the first page of
// the quick way through, so that whoever signs it knows what they are signing. No screen code, so that it can be tested.

import type { Certificate, Project, Settings } from '../model/types'
import { inOneLine } from '../model/address'
import { earlierOn, issuer, samePlace } from './life'
import { blank, boards, isSpare, observations, partsOn, rolesOn, rows, sigKey, str, dateText, type FormDef } from './schema'
import { nameOn, TESTERS } from './quickSteps'
import { aboutTester, isAboutTester, testersKnown } from './testers'
import { stillUsual } from './usualIn'

export interface Given {
  key: string
  label: string
  says: string
  /** The part of the form it is in, and the box, where it is one. */
  section: string
  box?: string
}
export type FromWhere = 'job' | 'yours' | 'last' | 'usual'
export interface Lot {
  from: FromWhere
  title: string
  list: Given[]
}

const TITLE: Record<FromWhere, string> = { job: 'From the build', yours: 'Your own details', last: 'From the last one here', usual: 'The usual answers' }
/** How each is said in a line of all of them. */
const IN_A_LINE: Record<FromWhere, string> = { job: 'the build', yours: 'your own details', last: 'the last one here', usual: 'the usual answers' }

const several = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const same = (a: unknown, b: unknown) => str(a).trim() === str(b).trim()

export function startsWith(form: FormDef, cert: Certificate, p: Project, s: Settings): Lot[] {
  const { data } = cert
  const got = cert.pulled?.got ?? {}
  const before = earlierOn(p, form.id).filter((c) => c.id !== cert.id)[0]
  const last = before ? samePlace(before, form) : {}
  const mine = new Set(testersKnown(s))
  const ofIt = Object.values(aboutTester(s, str(data.instMft)))
  const lots: Record<FromWhere, Given[]> = { job: [], yours: [], last: [], usual: [] }

  const co = issuer(cert, p, s)
  if (!blank(co.name)) lots.yours.push({ key: 'company', label: 'From', says: [co.name, co.registration].map((x) => x.trim()).filter(Boolean).join(' · '), section: 'company' })
  const usual = stillUsual(form, cert)
  const taken = new Set(usual.map((x) => x.key))
  lots.usual.push(...usual.map((x) => ({ key: x.key, label: x.label, says: x.says, section: x.section, ...(x.field ? { box: x.field.id } : {}) })))

  for (const sec of partsOn(form, data)) {
    const has = (from: FromWhere, says: string) => lots[from].push({ key: `part:${sec.id}`, label: sec.title.replace(/^[A-Z]\.\s+/, ''), says, section: sec.id })
    if (sec.kind === 'fields')
      for (const f of sec.fields) {
        const v = data[f.id]
        if (f.auto || taken.has(f.id) || blank(v) || v === false) continue
        const from: FromWhere | undefined = (TESTERS.includes(f.id) && mine.has(str(v).trim())) || (isAboutTester(f.id) && ofIt.includes(str(v))) ? 'yours' : f.id in got && same(got[f.id], v) ? 'job' : f.id in last && same(last[f.id], v) ? 'last' : undefined
        if (from) lots[from].push({ key: f.id, label: nameOn(form, f), says: f.type === 'check' ? 'Yes' : /address/i.test(f.id) ? inOneLine(str(v)) : dateText(str(v)), section: sec.id, box: f.id })
      }
    else if (sec.kind === 'boards') {
      const list = boards(data)
      const n = (cid: boolean) => list.reduce((t, b) => t + b.circuits.filter((r) => !isSpare(r) && !!r.cid === cid).length, 0)
      if (n(true)) has('job', `${several(n(true), 'circuit')} on ${several(list.filter((b) => b.circuits.some((r) => r.cid)).length, 'board')}`)
      else if (n(false) && last.boards) has('last', several(n(false), 'circuit'))
    } else if (sec.kind === 'table') {
      const n = rows(data, sec.id).filter((r) => r.rid).length
      if (n) has('job', several(n, 'line'))
    } else if (sec.kind === 'observations') {
      const n = observations(data).filter((o) => o.oid).length
      if (n) has('job', several(n, 'observation'))
    } else if (sec.kind === 'signatures')
      for (const r of rolesOn(sec, data)) {
        const name = str(data[sigKey(r.id, 'name')]).trim()
        if (name && s.engineers.some((e) => e.name.trim() === name)) lots.yours.push({ key: `sig:${r.id}`, label: r.label, says: name, section: sec.id })
      }
  }
  return (Object.keys(lots) as FromWhere[]).flatMap((from) => (lots[from].length ? [{ from, title: TITLE[from], list: lots[from] }] : []))
}

/** How much of it there is and where it comes from, in one line. */
export function startsSay(lots: readonly Lot[]): string {
  const from = lots.map((x) => IN_A_LINE[x.from])
  return from.length < 2 ? from.join('') : `${from.slice(0, -1).join(', ')} and ${from[from.length - 1]}`
}
export const startsCount = (lots: readonly Lot[]): number => lots.reduce((n, x) => n + x.list.length, 0)
