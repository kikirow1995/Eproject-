// Who can use which of the two apps: Certiphase, for the people who work here, and EProject. Each is given and taken away on
// its own, by the creator. The words for it are the same on both sides.

export type App = 'certiphase' | 'eproject'
export const APPS: Record<App, string> = { certiphase: 'Certiphase', eproject: 'EProject' }

export interface Somebody {
  name: string
  email: string
  /** What they are in EProject, or were, or would be. */
  kind: 'engineer' | 'customer'
  /** In EProject they are one of the creator's own company, and see its jobs. */
  ours: boolean
  /** Their own company there, if they have one. */
  company: string
  certiphase: boolean
  eproject: boolean
}

export const called = (p: Pick<Somebody, 'name' | 'email'>): string => p.name.trim() || p.email
/** What they are to the company, in a word or two. */
export function whoIs(p: Somebody & { staff: boolean }): string {
  const there = p.kind === 'customer' ? 'EProject customer' : !p.ours ? `EProject user${p.company ? `, ${p.company}` : ''}` : ''
  if (p.certiphase) return there && p.eproject ? `Employee and ${there}` : 'Employee'
  return there || (p.staff && !p.eproject ? 'Former employee' : 'EProject user in your company')
}

/** What the creator is asked before it is done. */
export function askAbout(p: Somebody, app: App, on: boolean): { title: string; words: string; yes: string } {
  const name = called(p)
  const other = p[app === 'certiphase' ? 'eproject' : 'certiphase']
  const rest = APPS[app === 'certiphase' ? 'eproject' : 'certiphase']
  const kept = other ? ` Their access to ${rest} stays as it is.` : ''
  if (on)
    return {
      title: `Give ${name} access to ${APPS[app]}?`,
      yes: 'Give access',
      words:
        (app === 'certiphase'
          ? `They will be able to sign in to Certiphase as an employee, with their own jobs, calendar, timesheet, leave and bonus.${p.kind === 'customer' ? ' This person is a customer in EProject, so check that they work for you.' : ''}`
          : p.ours
            ? 'They will be able to open all of your company’s projects in EProject, for drawings, testing and certificates. There is no charge.'
            : 'They will have their own EProject account back, as it was. They will not see your company’s projects.') + (other ? kept : ` They will not have access to ${rest}.`),
    }
  return {
    title: `Remove ${APPS[app]} access for ${name}?`,
    yes: 'Remove access',
    words:
      (app === 'certiphase' ? 'They will no longer be able to open Certiphase. Their job records are kept.' : `They will no longer be able to open EProject. ${p.ours ? 'Everything they made there is kept.' : 'What they have there is kept, and any payments they make for it stop.'}`) +
      (other ? kept : ` They do not have ${rest}, so they will not be able to sign in at all. You can give access again at any time.`),
  }
}
/** What is said once it has been. */
export const saidOf = (p: Somebody, app: App, on: boolean): string => `${APPS[app]} access ${on ? 'given to' : 'removed for'} ${called(p)}`
