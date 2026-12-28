// The picture that goes with each kind of file: a build, a quote, and every kind of certificate. It is drawn here and
// nowhere else, so that an EICR looks like an EICR on every page.

import { BadgeCheck, Building, Building2, ClipboardCheck, EvCharger, Factory, FileStack, FileText, Flame, Hammer, House, Lightbulb, Plug, ReceiptPoundSterling, ReceiptText, ScrollText, ShieldAlert, Sun, WashingMachine, type LucideIcon } from 'lucide-react'
import { certKind, kindOfForm, kindsOn, sideOf, type CertKind } from '../certs/kinds'
import type { PaperKind } from '../model/papers'
import type { CertLine, ProjectMeta } from '../model/types'
import './kind.css'

const PICTURE: Record<CertKind, LucideIcon> = {
  eicr: ClipboardCheck,
  remedial: Hammer,
  eic: BadgeCheck,
  minor: Plug,
  fire: Flame,
  emergency: Lightbulb,
  ev: EvCharger,
  solar: Sun,
  pat: WashingMachine,
  safety: ShieldAlert,
  other: FileText,
}

/** The picture by itself, in its colour. */
export function KindMark({ kind, size = 16 }: { kind: CertKind; size?: number }) {
  const Icon = PICTURE[kind]
  return <Icon size={size} className={`fk fk-${kind}`} />
}

/** A certificate, by its form: the square at the front of its line. */
export function CertIcon({ formId, size = 18 }: { formId: string; size?: number }) {
  const kind = kindOfForm(formId)
  const Icon = PICTURE[kind]
  return (
    <span className={`proj-ico fk fk-${kind}`} title={certKind(kind).name}>
      <Icon size={size} />
    </span>
  )
}

/** What kind it is, in a word. */
export function KindTag({ kind }: { kind: CertKind }) {
  const Icon = PICTURE[kind]
  return (
    <span className={`fk-tag fk fk-${kind}`}>
      <Icon size={13} /> {certKind(kind).name}
    </span>
  )
}

/** A quote or an invoice: neither looks like a certificate. */
export function PaperIcon({ kind, size = 18 }: { kind: PaperKind; size?: number }) {
  const Icon = kind === 'invoice' ? ReceiptPoundSterling : ScrollText
  return (
    <span className="proj-ico fk fk-paper" title={kind === 'invoice' ? 'Invoice' : 'Quote'}>
      <Icon size={size} />
    </span>
  )
}

/** What has to be known of a job for its picture. */
export interface JobLook {
  only?: ProjectMeta['only']
  kind?: ProjectMeta['kind']
  premises?: ProjectMeta['premises']
  certs?: readonly Pick<CertLine, 'formId' | 'old'>[]
  counts?: Pick<ProjectMeta['counts'], 'certificates'>
}

/** A home looks like one, and somewhere that people work does not. */
export const placeIcon = (premises?: ProjectMeta['premises']): LucideIcon => (premises === 'industrial' ? Factory : premises === 'commercial' ? Building : House)

/** What a job is: a build, a site of them, the certificate that is all there is to it, or a quote. */
function jobMark(m: JobLook): { Icon: LucideIcon; kind: string; say: string } {
  const side = sideOf(m)
  if (side === 'build') return m.kind === 'site' ? { Icon: Building2, kind: 'build', say: 'A site of several buildings' } : { Icon: placeIcon(m.premises), kind: 'build', say: 'A build' }
  if (side === 'paper') return { Icon: ReceiptText, kind: 'paper', say: 'Only a quote or an invoice' }
  const kinds = kindsOn(m)
  return kinds.length === 1 ? { Icon: PICTURE[kinds[0]], kind: kinds[0], say: `Certificates only: ${certKind(kinds[0]).name}` } : { Icon: FileStack, kind: 'certs', say: 'Certificates only' }
}

export function JobIcon({ m, size = 18 }: { m: JobLook; size?: number }) {
  const { Icon, kind, say } = jobMark(m)
  return (
    <span className={`proj-ico fk fk-${kind}`} title={say}>
      <Icon size={size} />
    </span>
  )
}
export function JobMark({ m, size = 18 }: { m: JobLook; size?: number }) {
  const { Icon, kind } = jobMark(m)
  return <Icon size={size} className={`fk fk-${kind}`} />
}
