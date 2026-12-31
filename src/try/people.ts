// Everybody there is to be when the app is tried out, one of each sort of person that it is for. Words only: what each of them
// has is in made.ts, and what there is to try as each of them is in tasks.ts. Nobody here is real.

import { MADE_UP } from '../account/state'
import type { ID } from '../model/types'
import type { PersonId } from './state'

export interface Somebody {
  id: PersonId
  group: 'Yours' | 'Electricians' | 'Customers' | 'Clients from the films' | 'Certiphase'
  name: string
  /** What sort of person, in a few words. */
  is: string
  pays: string
  /** What is there for them. */
  say: string
  /** They are seen in the Certiphase part, which has a made-up company of its own. */
  team?: true
}

export const PEOPLE: Somebody[] = [
  { id: 'boss', group: 'Yours', name: 'Alex Carter', is: 'The creator, as you are', pays: 'Nothing: the app is theirs', say: 'Runs Carter Electrical and lets everybody else in. Has requests to answer, a job sent by another company, and everybody’s notes.' },
  { id: 'owner', group: 'Electricians', name: 'Sam Reed', is: 'Owns a company that pays', pays: '£20 a month for two', say: 'Reed Electrical, with one engineer. Has a business park to look after, and the team and the card to see to.' },
  { id: 'staff', group: 'Electricians', name: 'Lee Novak', is: 'An engineer in somebody else’s company', pays: 'Nothing: the company pays', say: 'Works for Sam Reed. Has all of the company’s jobs, and no page for the team or for paying.' },
  { id: 'free', group: 'Electricians', name: 'Jo Marsh', is: 'Owns a company let in free', pays: 'Nothing', say: 'Marsh & Co. Passes jobs and notes to Alex, and is sent some back.' },
  { id: 'unpaid', group: 'Electricians', name: 'Nina Spark', is: 'An electrician who has not paid yet', pays: 'Nothing yet. It would be £15 a month', say: 'Spark & Co. Can look and print, but not make or change anything until the membership is started.' },
  { id: 'customer', group: 'Customers', name: 'Dee Walsh', is: 'A customer who pays', pays: '£10 a month', say: 'Has reported a fault, and has an invoice for the kitchen.' },
  { id: 'package', group: 'Customers', name: 'Ali Khan', is: 'A customer with a package', pays: '£25 a month, with tests and call-outs in it', say: 'A landlord with a café. A test is booked for today, and the next one is on its way.' },
  { id: 'let-in', group: 'Customers', name: 'Morgan Price', is: 'A customer let in free', pays: 'Nothing', say: 'Has a quote to answer for lights in the loft room.' },
  { id: 'not-paid', group: 'Customers', name: 'Una Field', is: 'A customer who has not paid', pays: 'Nothing yet. It would be £10 a month', say: 'Has joined, and gets no further than the page that asks to be paid. Two builds, a quote and a package are waiting behind it.' },
  { id: 'asked', group: 'Customers', name: 'Chris Hall', is: 'Asked to join, and has not yet', pays: 'Nothing: let in free', say: 'Has just pressed the link in the email. Has a name and a password to choose, and terms to agree to.' },
  { id: 'home', group: 'Clients from the films', name: 'Pat Lowe', is: 'A customer at home', pays: '£10 a month', say: '8 Orchard Road, finished: the house in 3D, what every fuse is for, its certificate, and a quote to answer.' },
  { id: 'trade', group: 'Clients from the films', name: 'Robin Shaw', is: 'An engineer, half way through a job', pays: 'Nothing: the company pays', say: 'An engineer at Carter Electrical, with 8 Orchard Road half way through: to wire, price, test and certify.' },
  { id: 'site', group: 'Clients from the films', name: 'Rowan Ellis', is: 'A site developer', pays: '£10 a month', say: 'Rowan Homes. Orchard Rise, eight plots and a road, handed over with every certificate and everything on it.' },
  { id: 'work', group: 'Clients from the films', name: 'Erin Cole', is: 'A commercial customer', pays: '£10 a month', say: 'Harbour Group. Harbour House and eleven more places, with what is due at each and when.' },
  { id: 'employee', group: 'Certiphase', team: true, name: 'Sam Carter', is: 'An employee', pays: 'Nothing: they work for you', say: 'Sees only their own work: jobs, tasks, hours, certificates, receipts, leave and bonus.' },
  { id: 'certiphase', group: 'Certiphase', team: true, name: 'Alex Morgan', is: 'You, as the one who runs it', pays: 'Nothing: it is yours', say: 'Everybody’s jobs and hours, clients, charges, certificates, leave to decide and people.' },
]
export const somebody = (id: PersonId): Somebody => PEOPLE.find((p) => p.id === id)!

const no = (n: number): ID => MADE_UP + String(n).padStart(12, '0')
/** Whose account each of them has: what they have done is told by it, whatever they have changed their name or their address to since. The two who are seen in the Certiphase part are in a company of their own. */
export const WHO: Record<Exclude<PersonId, 'employee' | 'certiphase'>, ID> = {
  ...{ boss: no(11), trade: no(12), free: no(13), owner: no(14), staff: no(15), unpaid: no(31) },
  ...{ home: no(21), package: no(22), customer: no(23), asked: no(24), 'not-paid': no(32), 'let-in': no(33), site: no(34), work: no(35) },
}
/** The companies: whose jobs are whose. */
export const FIRMS = { carter: no(1), marsh: no(2), reed: no(3), spark: no(4) } as const
/** The jobs that what there is to try is done on. */
export const JOBS = {
  ...{ home: 'try-home', half: 'try-half-way', site: 'try-orchard-rise', work: 'try-harbour-house', una: 'try-orchard-close', unas: 'try-field-row' },
  ...{ cafe: 'made-cafe', church: 'made-church', high: 'made-high', mill: 'made-mill', workshop: 'made-workshop' },
  ...{ park: 'made-site', weir: 'try-weir-road', flat: 'made-flat', walk: 'try-church-walk', nina: 'try-station-road', ninas: 'try-kiln-studio' },
} as const
/** The finished builds as the clients from the films have them in their accounts: to a customer a job goes by the number of their copy of it. */
export const COPIES = { home: no(41), site: no(42), work: no(43) } as const
