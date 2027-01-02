// What the section needs from wherever its things are really kept. There are two: the account system, for real
// (live.ts), and one that lives in the page, for the demo (demo.ts).

import type { Day, ID, Measure, Moment, Since, Table, Tables } from '../model/types'
import type { Somebody } from '../model/access'
import type { Feedback, Said, Step } from '../model/feedback'
import type { Op } from './rules'

/** It would not have it, and never will: there is no use in trying again. What it says is for the person to read. */
export class Refused extends Error {}
/** It could not be reached. Worth trying again. */
export class Away extends Error {
  constructor(said = 'There is no connection just now. Try again when you have signal.') {
    super(said)
  }
}
/** The account system has not been told about this section yet. */
export class NotSetUp extends Error {}
/** Whoever is signed in is not on the team, or no longer is. */
export class NotOnTeam extends Error {}

export interface Pulled {
  at: Moment
  rows: { [T in Table]?: Tables[T][] }
  /** How many of each there are to see now, whether or not they have changed. */
  counts: Partial<Record<Table, number>>
  /** What it has a place for besides. One from before it could say so says nothing. */
  has?: Since[]
  /** Whether they can make quotes and invoices here. */
  papers?: boolean
}

export interface Account extends Somebody {
  id: ID
  email: string
  /** Is on the staff here, now or before. */
  staff: boolean
  /** Has opened their link and chosen a password. */
  joined: boolean
  seen_at: Moment | null
  /** The account system is from before the two could be given one at a time: only the staff are known of. */
  old?: boolean
  /** Whether the AI is switched on for them in each of the two, and whether anything else has been said of it for them by name. Nothing, where that is not known. */
  ai_certiphase?: boolean
  ai_eproject?: boolean
  ai_own?: boolean
}
/** Somebody who has an account in EProject, and was not known to when they were added here. */
export interface Known {
  name: string
  email: string
  kind: Somebody['kind']
  company: string
  open: boolean
}
export interface Invited {
  id?: ID
  link?: string
  already?: boolean
  /** Nothing has been done yet: the creator is to say whether this is who they meant. */
  there?: Known
}

export interface Backend {
  demo?: boolean
  /** Everything that has changed since then, or everything there is. */
  pull(since?: Moment, only?: Table[]): Promise<Pulled>
  send(op: Op): Promise<void>
  /** How everybody has done between two days. */
  measures(from: Day, to: Day): Promise<Measure[]>
  /** How many of the others are off on each day, without saying who. */
  away(from: Day, to: Day): Promise<{ day: Day; n: number }[]>
  putFile(path: string, file: Blob): Promise<void>
  getFile(path: string): Promise<Blob>
  /** Only the creator is told, or can do, any of the rest. */
  /** Clear out what is stored that nothing points at any more. */
  tidy(): Promise<void>
  accounts(): Promise<Account[]>
  /** Add somebody. With `link`, they get one to be sent by hand; without, an email. `sure`: it is known that they have an account in EProject. */
  invite(who: { email: string; name: string; link: boolean; eproject?: boolean; sure?: boolean }): Promise<Invited>
  /** A link for somebody who has lost theirs, or their password. */
  link(who: ID): Promise<string>
  /** Let somebody into either of the two apps, or take it away. The one that is not named stays as it was. */
  give(who: ID, what: { certiphase?: boolean; eproject?: boolean }): Promise<void>
  /** What is said about the app itself: everybody has their own, and the creator has them all. */
  feedback: {
    list(): Promise<Feedback[]>
    /** Sent twice over a poor signal, it is still only one. */
    send(x: Said, pictures: Blob[]): Promise<void>
    picture(id: ID, n: number): Promise<Blob>
    say(id: ID, words: string): Promise<void>
    /** Only the creator says where it has got to. */
    mark(id: ID, step: Step): Promise<void>
    seen(id: ID): Promise<void>
    remove(x: Feedback): Promise<void>
  }
}
