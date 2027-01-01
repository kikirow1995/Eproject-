// Which parts a certificate has on paper, in what order, and the number of each of them. The print goes by this and so does the form on
// the screen, so that whoever has the one in front of them finds their way about the other.

import type { Certificate, Settings } from '../model/types'
import { layoutOf } from './forms'
import { LAID } from './names'
import { askedFor, blank, boards, boxValue, mayBeUnsigned, partsOn, rolesOn, saidRows, sigKey, str, type FieldDef, type FormDef, type SectionDef, type SignRole } from './schema'

type Of<K extends SectionDef['kind']> = Extract<SectionDef, { kind: K }>

/** Its parts have numbers. One that went out on a layout of before this one has them as they were then. */
export const hasNumbers = (form: FormDef, cert: Certificate): boolean => !form.laid && layoutOf(cert) >= LAID

/** What is only on a certificate where somebody has given it: a box for it with nothing in it looks forgotten. The size of a fire alarm and its panel are among them, as no form in the standard asks for either. */
const WHERE_GIVEN = new Set(['clientPhone', 'clientEmail', 'occupier', 'zones', 'devices', 'panel', 'panelLocation'])
/** Whether there is to be a box for it on paper, with this in it. `byHand`: it is printed to be filled in with a pen, and has every box. */
export const hasBox = (cert: Certificate, f: FieldDef, v: unknown, byHand = false): boolean =>
  !((f.quiet || (!cert.from && !byHand && WHERE_GIVEN.has(f.id))) && !str(v).trim()) &&
  // a box that the certificate it was copied from never had was not left empty on it
  !(cert.from && v === undefined)

/** The extra sheet for a board is the board itself, as it is on paper. */
const isSheet = (form: Pick<FormDef, 'id'>, cert: Certificate): boolean => form.id === 'sheet-board' && !cert.from && !cert.rev && !cert.replacedBy

/**
 * The schedules of circuits go at the back, on pages of their own that lie on their side, with the instruments, which are named on them.
 * Any other table that has pages like that goes before them. Where there is no schedule that is said there, after all the rest.
 */
export function inOrder<S extends SectionDef>(form: Pick<FormDef, 'id' | 'sections'>, cert: Certificate, parts: readonly S[]): S[] {
  if (isSheet(form, cert)) return [...parts]
  const schedules = form.sections.some((x) => x.kind === 'boards')
  const back = (x: SectionDef) => (x.kind === 'table' && x.wide ? 1 : x.kind === 'boards' ? 2 : x.id === 'instruments' && schedules ? 3 : 0)
  return [...parts].sort((a, b) => back(a) - back(b))
}

/** Who there is a place for. Once it is issued, a second pair of eyes that nobody gave is left out. Whoever receives it can still sign by hand, and so can whoever turns the supply back on after an isolation that goes out while the work is being done. */
export function signersOn(sec: Of<'signatures'>, cert: Certificate): SignRole[] {
  const penned = (r: SignRole) => r.id === 'customer' || r.id === 'restored'
  return rolesOn(sec, cert.data).filter((r) => cert.status !== 'issued' || !mayBeUnsigned(r) || penned(r) || ['name', 'signature', 'date'].some((k) => str(cert.data[sigKey(r.id, k)]).trim()))
}

/** There is something of whoever it is from to go at the top of it. A copy that says nothing of them has no part for it. */
export const hasFirm = (cert: Certificate, co: Settings['company']): boolean => !cert.from || [co.name, co.address, co.postcode, co.phone, co.registration].some((x) => x?.trim())

export interface OnPaper {
  /** The parts that are printed, one after another. The instruments are not among them where they are named on the schedules. */
  order: SectionDef[]
  /** There is a schedule of circuits at the back, which is an empty one where it is to be filled in by hand. */
  scheduled: boolean
  /** It is nothing but that. What it belongs with stands over it, and there is no page before it. */
  alone: boolean
  /** The boxes of a part that are asked for. */
  asked: (x: Of<'fields'>) => FieldDef[]
  /** A table with too many columns for an upright page, where there is something in it or it is to be written in by hand. */
  onSide: (x: SectionDef) => boolean
}
export function onPaper(form: FormDef, cert: Certificate, byHand = false): OnPaper {
  const { data } = cert
  const scheduled = byHand || boards(data).length > 0
  /** Filled in by hand, it has on it whatever waits for an answer that nobody has given yet, such as the lists for each kind of visit. One that waits for itself is only there with something in it. */
  const waits = (when: string | undefined, id?: string): boolean => {
    const of = byHand && when ? /^[^!=]+/.exec(when)?.[0] : undefined
    return !!of && of !== id && blank(data[of])
  }
  const asked = (x: Of<'fields'>) => x.fields.filter((f) => askedFor([f], data).length > 0 || waits(f.when, f.id))
  const now = partsOn(form, data)
  const parts = form.sections.filter((x) => now.includes(x) || (x.kind === 'checklist' && waits(x.when)))
  // a part that prints nothing is left out, as what is before it would not be known for the last thing there is. A copy ends with one of those, for what ours has no box for
  const printed = (x: SectionDef) => (x.kind === 'fields' ? asked(x).some((f) => hasBox(cert, f, boxValue(f, data, cert.status === 'issued'), byHand)) : x.kind !== 'signatures' || signersOn(x, cert).length > 0)
  const named = scheduled && form.sections.some((x) => x.kind === 'boards')
  return {
    order: inOrder(form, cert, parts.filter(printed)).filter((x) => x.id !== 'instruments' || !named),
    scheduled,
    alone: isSheet(form, cert) && scheduled,
    asked,
    onSide: (x) => x.kind === 'table' && !!x.wide && (byHand || saidRows(x, data).length > 0),
  }
}

/** The number that each part has on paper, by what the part is kept under, for the form on the screen. `firm`: there is a part for who it is from. `photos`: there are photos at the end of it. */
export function numbersOn(form: FormDef, cert: Certificate, { firm, photos }: { firm: boolean; photos: boolean }): Map<string, number> {
  const out = new Map<string, number>()
  if (!hasNumbers(form, cert)) return out
  const { order, scheduled } = onPaper(form, cert)
  // the extra sheet for a board is nothing without one: its numbers are there from the start
  const alone = isSheet(form, cert)
  const has = (id: string) => form.sections.some((x) => x.id === id)
  let n = 0
  if (firm && !alone) out.set('company', ++n)
  for (const x of order) {
    if (alone && x.kind !== 'boards') continue
    out.set(x.id, ++n)
    if (x.kind !== 'boards' || !(scheduled || alone)) continue
    // what it was tested with and who tested it have numbers of their own on the same page
    if (has('instruments')) out.set('instruments', ++n)
    n++
    if (alone) for (const s of form.sections) if (s.kind === 'signatures') out.set(s.id, n)
    if (alone) break
  }
  if (photos) out.set('photos', ++n)
  return out
}
