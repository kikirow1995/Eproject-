// The company's own details: its name, logo and how to get hold of it. They are typed
// in Settings, or come from a file made there, so that everyone in a firm has the same
// on their pages and paperwork without typing it again.

import type { Project, Settings } from './types'

export type Company = Settings['company']
const KEYS = ['name', 'address', 'postcode', 'phone', 'email', 'website', 'scheme', 'registration', 'logo'] as const satisfies readonly (keyof Company)[]

export interface CompanyFile {
  app: 'eproject'
  kind: 'company'
  version: 1
  company: Partial<Company>
}

/** Only words, and a picture held in the file itself: never an address to fetch one from. */
function clean(raw: unknown): Partial<Company> {
  const out: Partial<Company> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const k of KEYS) {
    const v = (raw as Record<string, unknown>)[k]
    if (typeof v !== 'string' || !v.trim()) continue
    if (k === 'logo' && !/^data:image\/(png|jpeg|webp);base64,/.test(v)) continue
    out[k] = v
  }
  return out
}

export const isCompanyFile = (raw: unknown): raw is CompanyFile => !!raw && typeof raw === 'object' && (raw as CompanyFile).kind === 'company' && !!(raw as CompanyFile).company

export const companyFile = (c: Company): CompanyFile => ({ app: 'eproject', kind: 'company', version: 1, company: clean(c) })

/** Put a company's details in the settings. What the file does not say is left as it was. */
export function takeCompany(s: Settings, raw: unknown, blanksOnly = false) {
  for (const [k, v] of Object.entries(clean(raw)) as [keyof Company, string][]) if (!blanksOnly || !s.company[k].trim()) s.company[k] = v
}

/**
 * The company a copy of the app was put up for, written into its page as
 * `<script type="application/json" id="company">{ "name": …, "logo": … }</script>`.
 * The app as it is given out has none.
 */
export function builtIn(): Partial<Company> | undefined {
  const text = typeof document === 'undefined' ? undefined : document.getElementById('company')?.textContent
  if (!text) return undefined
  try {
    const c = clean(JSON.parse(text))
    return Object.keys(c).length ? c : undefined
  } catch {
    return undefined
  }
}

/** The settings to work on a job with: one's own, but with the name and badge of the firm whose job it is. */
export const settingsOn = (p: Pick<Project, 'from'>, s: Settings): Settings =>
  p.from?.company ? { ...s, company: { name: '', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '', ...p.from.company } } : s
