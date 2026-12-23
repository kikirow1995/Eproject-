// A job that is only here for its certificates: nothing is drawn, so who it is
// for and where it is are typed on the certificate, and the job takes them from
// there. The next certificate on the same job then has them already.

import type { Certificate, Project } from '../model/types'
import { str } from './schema'

const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i

/** An address as it is typed in one box, as the address and its postcode. */
export function splitAddress(text: string): { address: string; postcode: string } {
  const lines = text.split('\n').map((x) => x.trim()).filter(Boolean)
  const last = lines[lines.length - 1] ?? ''
  if (lines.length > 1 && POSTCODE.test(last)) return { address: lines.slice(0, -1).join('\n'), postcode: last }
  // written on the end of the last line: "14 Elm Road, Leeds LS1 4AB"
  const m = /^(.*?)[,\s]+([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})$/i.exec(last)
  if (m) return { address: [...lines.slice(0, -1), m[1]].join('\n'), postcode: m[2] }
  return { address: lines.join('\n'), postcode: '' }
}

const whole = (address: string, postcode: string) => [address, postcode].filter(Boolean).join('\n').trim()

/** Boxes on a certificate that say who and where the job is, and where the job keeps the same. */
const FOLLOWS: { box: string; get: (p: Project) => string; put: (p: Project, v: string) => void }[] = [
  { box: 'clientName', get: (p) => p.client.name, put: (p, v) => void (p.client.name = v) },
  { box: 'clientPhone', get: (p) => p.client.phone, put: (p, v) => void (p.client.phone = v) },
  { box: 'clientEmail', get: (p) => p.client.email, put: (p, v) => void (p.client.email = v) },
  { box: 'occupier', get: (p) => p.occupier, put: (p, v) => void (p.occupier = v) },
  {
    box: 'clientAddress',
    get: (p) => whole(p.client.address, p.client.postcode),
    put: (p, v) => {
      const a = splitAddress(v)
      Object.assign(p.client, { address: a.address, postcode: a.postcode })
    },
  },
  {
    box: 'siteAddress',
    get: (p) => whole(p.siteAddress, p.sitePostcode),
    put: (p, v) => {
      const a = splitAddress(v)
      p.siteAddress = a.address
      p.sitePostcode = a.postcode
    },
  },
]

/** The name of a job nobody has named: where it is, or who it is for. */
export const jobName = (client: string, address: string): string => address.split('\n')[0].trim() || client.trim() || UNNAMED
export const UNNAMED = 'Certificates'

/**
 * After a change to a certificate on a job with no build, the job follows it:
 * where the job said what the certificate said before, or said nothing. One
 * that was typed differently on the job, on purpose, is left alone.
 */
export function followCert(p: Project, before: Record<string, unknown>, c: Certificate): void {
  if (p.only !== 'certs') return
  const auto = p.name === jobName(p.client.name, p.siteAddress)
  for (const f of FOLLOWS) {
    const was = str(before[f.box]).trim()
    const now = str(c.data[f.box]).trim()
    if (was === now) continue
    const job = f.get(p).trim()
    if (!job || job === was) f.put(p, now)
  }
  if (auto) p.name = jobName(p.client.name, p.siteAddress)
}
