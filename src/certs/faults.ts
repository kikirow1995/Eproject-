// What the certificates of a job have to say for the one list on its Notes page: what cannot be right on each of them that can
// still be put right, by the same rules, in the same words and under the same names as its own check has it. So what somebody
// says to it in one place holds in the other. What is only still to be filled in is one line for the whole of a certificate. One
// that has been issued is never gone over again.
//
// It goes by every form there is, so it is fetched when it is wanted, and only for a job that has one to go through.

import { current, isDraft } from 'immer'
import type { Fault } from '../elec/faults'
import { markOf } from '../model/checked'
import type { Certificate, ID, Project, Settings } from '../model/types'
import { onThisJob } from './absent'
import { followCert } from './both'
import { lookOver, type CheckRow, type Looked } from './check'
import { writeIn } from './device'
import { formOf } from './forms'
import { plainly } from './looked'
import { isSheet, nameAndNo } from './names'
import { keepInStep } from './quickOffers'
import { boards, boxesFollow, type FormDef } from './schema'

/** What a card of many of a kind is called, for what is only ever said of a certificate: what a job says of a circuit too has the name that it has there. */
export const CALLED: Record<string, string> = {
  gaps: 'Certificates to finish',
  'number-twice': 'Certificate numbers used twice',
  whose: 'For another client than the build',
  calibration: 'Testers out of calibration',
  'said-no': 'Recorded as not right',
  'na-rcd': 'Tests down as N/A that are needed',
  'na-ring': 'Tests down as N/A that are needed',
  'na-afdd': 'Tests down as N/A that are needed',
  'code-no-obs': 'Codes with no observation',
  'not-done': 'Work not ticked as done',
  'obs-blank': 'Observations with no words',
  'obs-code': 'Codes that differ from the schedule',
  'obs-where': 'Observations that do not say where',
  future: 'Dates that have not come yet',
  'main-ms': 'Main switches that are slow to trip',
  'bad-overall': 'Results that differ from the codes',
  'odd-overall': 'Results that differ from the codes',
  'fi-overall': 'Results that differ from the codes',
  'no-result': 'Results that differ from the codes',
  'goes-well': 'Results that differ from the codes',
  'goes-on': 'Extra sheets',
  'goes-out': 'Extra sheets',
  'ends-first': 'Dates the wrong way round',
  before: 'Dates the wrong way round',
  last: 'Dates the wrong way round',
  signed: 'Signed before the work was done',
  long: 'Work that went on for very long',
  next: 'Next dates to look at',
  'next-apart': 'Next dates to look at',
  expired: 'Past the day they were to be replaced',
  late: 'The network operator told late',
  'ev-dno': 'The network operator not told',
  area: 'The network operator of another area',
  times: 'Times the wrong way round',
  ages: 'Ages that cannot both be so',
  unread: 'Figures that cannot be checked',
  twice: 'Numbers used twice',
  // a circuit's, which a job has from its design checks or cannot have
  'dev-type': 'Letters that no breaker has',
  'max-zs': 'Maximum Zs that does not match the device',
  'tt-time': 'Disconnection times on a TT supply',
  ka: 'Devices marked for less than the fault current',
  cable: 'Cables that carry less than their device',
  'ring-dev': 'Rings behind the wrong size of device',
  'rcd-ac': 'Type AC RCDs',
  // a board's, and the supply's
  spd: 'Surge protection that does not work',
  'zdb-under': 'Zdb lower than Ze',
  'ipf-over': 'Fault currents higher than at the supply',
  'ze-zero': 'Ze',
  'ze-high': 'Ze',
  'ze-low': 'Ze',
  'ze-ra': 'Ze',
  ipf: 'Fault current at the supply',
  earth: 'Earthing conductor',
  bond: 'Bonding conductors',
  demand: 'Maximum demand',
  'ra-high': 'Earth electrode',
  volts: 'Voltage of the supply',
  means: 'Means of earthing',
  freq: 'Frequency of the supply',
  'main-small': 'Main switches smaller than the fuse',
  'main-rcd': 'Main switches down as an RCD, and not as one',
  exception: 'Sockets with no RCD',
  'ev-dev': 'Charge points on too small a device',
  'ev-pen': 'Charge points on a PME supply',
  'ev-phases': 'Charge points that differ from the supply',
  'ev-cert': 'Certificates named with no number',
  'low-ir': 'Insulation below the minimum',
  // what was found, and what the result makes of it
  lim: 'Limitations with nothing said about them',
  hidden: 'Hidden cables ticked as looked at',
  crossed: 'Crossed, and nothing said about it',
  'none-left': 'Crossed, and nothing said about it',
  'nothing-else': 'Down as needing nothing else',
  complies: 'Said to comply, with something against it',
  accepted: 'Signed as accepted, with work still to do',
  'bad-part': 'Parts that differ from the result',
  'left-off': 'Systems not left working',
  'left-why': 'Systems not left working',
  uncoded: 'Defects with no code',
  'no-work': 'Call-outs that do not say what was done',
  'bad-bare': 'Results with nothing to say what is wrong',
  'bad-none': 'Results with nothing to say what is wrong',
  'row-good': 'Failures beside a good result',
  'failed-bare': 'Failures with nothing said about them',
  'pass-with': 'Passes that do not look like one',
  'no-earth': 'Class I with no earth reading',
  'why-not': 'Not tested, and nothing says why',
  told: 'Nobody told of what was found',
  reported: 'Nobody told of what was found',
  'risk-high': 'A risk that is still high',
  'risk-live': 'Work on something live',
  'back-on': 'Power put back on, and not tested',
  // fire, emergency lighting, solar
  'fire-class': 'Extinguishers and what they are for',
  sound: 'Sound levels',
  standby: 'How long batteries last',
  hours: 'How long batteries last',
  'ran-short': 'Lights that went out early',
  rate: 'Rates of false alarms',
  'rate-bare': 'Rates of false alarms',
  soak: 'Soak tests',
  yield: 'What solar makes in a year',
  self: 'What solar makes in a year',
  vented: 'Vented batteries',
  small: 'More than the form is for',
  'central-na': 'Items about a central battery',
  'not-full': 'What a short test cannot show',
  count: 'How many lights there are',
  'voc-modules': 'Strings with the wrong voltage',
  'voc-apart': 'Strings with the wrong voltage',
  'which-report': 'Reports with no number given',
  'over-g98': 'More power than the form is for',
  'for-ni': 'Forms for another network operator',
  // the lists, held to the job
  'item-none': 'Items that differ from the build',
  'item-there': 'Items that differ from the build',
}
/** Which rule it is, whichever column of a line it is about. */
const ruleOf = (code: string): string => (code.startsWith('unread-') ? 'unread' : code.startsWith('low-ir') ? 'low-ir' : code)

const LEVEL = { error: 'fail', warn: 'warn', info: 'info' } as const

/** Whether it is gone over: a draft, or one copied from another app that may have been read wrong. A PDF kept as it came has nothing in it to go by. */
export const goneOver = (c: Certificate): boolean => (c.status !== 'issued' || !!c.from) && !c.file && !c.replacedBy

/** Every row, each by itself, whatever has been said to it. Of one that was put away by its words, before there were names to go by, nothing is said again. */
const rowsOf = ({ open, know, fine }: Looked): CheckRow[] => [...open, ...know, ...fine.filter((r) => r.was)].flatMap((r) => r.each ?? [r])

/** What the check of one has to say. Of a copy that is nothing about what is missing: it says what the original does. */
export const checkOf = (form: FormDef, c: Certificate, p: Project, today: string | undefined, company?: Settings['company']): Looked => lookOver(form, c, p, today, company, !c.from)

/** The circuit of the job, or the board of it, that a line of a schedule came from. */
function onJob(p: Project, c: Certificate, r: CheckRow): Pick<Fault, 'circuitId' | 'color' | 'target'> {
  if (p.only) return {}
  const cell = /^b(\d+):(?:r(\d+):)?/.exec(r.field ?? '')
  const b = cell ? boards(c.data)[Number(cell[1])] : undefined
  const own = r.job && r.key.startsWith('t:') ? r.key.split(':')[1] : cell?.[2] ? b?.circuits[Number(cell[2])]?.cid : undefined
  const circuit = own ? p.circuits.find((x) => x.id === own) : undefined
  if (circuit) return { circuitId: circuit.id, color: circuit.color, target: { t: 'circuit', id: circuit.id } }
  return b && !cell![2] && p.boards.some((x) => x.id === b.id) ? { target: { t: 'board', id: b.id } } : {}
}

/** Its press, as the certificate is when it comes to it: what was so when the list was made is not written over what has been done since. */
const press = (id: ID, key: string) => (d: Project) => {
  const c = d.certificates.find((x) => x.id === id)
  if (!c || !goneOver(c)) return
  const now = isDraft(d) ? current(d) : d
  const was = now.certificates.find((x) => x.id === id)!
  const form = formOf(was)
  const row = form && rowsOf(checkOf(onThisJob(form, now), was, now, undefined)).find((r) => r.key === key)
  if (!form || !row?.fix?.values) return
  const before = { ...was.data }
  writeIn(c, structuredClone(row.fix.values), row.code)
  // as it is where it is typed: what follows from another box goes on with it, and what the job has nothing for goes there
  if (c.status !== 'issued') {
    keepInStep(form, before, c.data)
    boxesFollow(form, before, c)
  }
  followCert(d, before, c)
  c.updated = new Date().toISOString()
}

/** The part of the form that it is in, without the letter that it has there. */
const partOf = (form: FormDef, id: string): string => (form.sections.find((s) => s.id === id)?.title ?? '').replace(/^[A-Z]\.\s+/, '')

function faultsOn(p: Project, c: Certificate, company: Settings['company'], today: string): Fault[] {
  const own = formOf(c)
  if (!own) return []
  const form = onThisJob(own, p)
  const name = c.from ? `${nameAndNo(c)}, copied from ${c.from.app}` : nameAndNo(c)
  const all = checkOf(form, c, p, today, c.from ? undefined : company)
  const out = rowsOf(all).flatMap((r): Fault[] => {
    // two with one number is a thing to put right, and not one of those that are still to be done
    if (r.gap && r.code !== 'number-twice') return []
    const rule = ruleOf(r.code)
    return [
      {
        key: r.key,
        kind: `c:${rule}`,
        ...(CALLED[rule] ? { many: CALLED[rule] } : {}),
        level: LEVEL[r.level],
        group: 'cert',
        title: r.about ?? (r.field === 'number' ? 'Certificate number' : partOf(form, r.section)),
        text: plainly(r),
        where: name,
        mark: markOf(r),
        ...(r.reg ? { reg: r.reg } : {}),
        ...(r.can ? {} : { must: true }),
        ...onJob(p, c, r),
        cert: { id: c.id, ...(r.field ? { at: r.field } : {}), ...(r.job ? { job: true } : {}) },
        // what is on a copy is held to the original first, and that is where it is
        ...(r.fix && !c.from ? { fix: { label: r.fix.label, ...(r.fix.alone ? { alone: true } : {}), do: press(c.id, r.key) } } : {}),
      },
    ]
  })
  const left = all.open.filter((r) => r.gap && r.code !== 'number-twice')
  if (left.length) {
    // gone to at the first of them that is a box: the rest of them are in its check
    const at = left.find((r) => r.field && !r.pull)
    out.push({
      key: `q:${c.id}:gaps`, kind: 'c:gaps', many: CALLED.gaps, level: 'info', group: 'cert', title: name, where: '', must: true,
      text: left.length === 1 ? 'One thing is still to be done before it is issued.' : `${left.length} things are still to be done before it is issued.`,
      cert: { id: c.id, ...(at ? { at: at.field, row: at.key } : {}) },
    })
  }
  return out
}

/** What a look over a certificate never goes by: the notes on the job, what has been said back to it, and what is kept beside it. */
export const APART: ReadonlySet<string> = new Set(['checked', 'away', 'notebook', 'updated', 'certificates', 'photos', 'explains', 'wishes', 'asked', 'progress', 'quote', 'quotes', 'extras', 'share', 'booked', 'status'])
const had = new WeakMap<Certificate, { from: readonly unknown[]; said: Fault[] }>()
/** All of them, for each state of the job: the very same list for whoever asks, so that nothing which hangs on it is worked out twice. */
const whole = new WeakMap<Project, { by: readonly unknown[]; all: Fault[] }>()
const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** Of the others only which there are and their numbers count: two may not have the same, but for one that takes the place of the other. */
const others = (p: Project) => p.certificates.map((c) => `${c.id} ${c.formId} ${c.number} ${c.from ? 'from' : c.file ? 'file' : ''} ${c.replaces ?? ''}`).join('\n')

/**
 * Every certificate that can still be put right, in the order they are in, and each thing said once. What it finds that the job
 * has to say of the same circuit, board or supply goes by the job's own key, and is left out by the list where the job says it.
 * `today`: the day it is where they are, as yyyy-mm-dd. Each is gone over again only when something that it goes by has changed.
 */
export function certFaults(p: Project, company: Settings['company'], today: string): Fault[] {
  const list = p.shared ? [] : p.certificates.filter(goneOver)
  if (!list.length) return []
  // the details of another firm are put together afresh each time they are asked for, so it goes by what they say
  const by = [today, ...Object.values(company)]
  const hit = whole.get(p)
  if (hit && same(hit.by, by)) return hit.all
  const kept = Object.isFrozen(p)
  const from = [...by, others(p), ...Object.entries(p).flatMap(([k, v]) => (APART.has(k) ? [] : [k, v]))]
  const said = new Set<string>()
  const all = list
    .flatMap((c) => {
      const was = kept ? had.get(c) : undefined
      // an extra sheet says how the certificate that it goes with stands
      const its = isSheet(c.formId) ? [...from, ...p.certificates] : from
      if (was && same(was.from, its)) return was.said
      const now = faultsOn(p, c, company, today)
      if (kept) had.set(c, { from: its, said: now })
      return now
    })
    .filter((f) => !said.has(f.key) && !!said.add(f.key))
  if (kept) whole.set(p, { by, all })
  return all
}
