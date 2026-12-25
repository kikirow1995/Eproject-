// What the section needs from wherever its things are really kept. There are two: the account system, for real
// (live.ts), and one that lives in the page, for the demo (demo.ts).

import type { Day, ID, Measure, Moment, Table, Tables } from '../model/types'
import type { Op } from './rules'

/** It would not have it, and never will: there is no use in trying again. What it says is for the person to read. */
export class Refused extends Error {}
/** It could not be reached. Worth trying again. */
export class Away extends Error {}
/** The account system has not been told about this section yet. */
export class NotSetUp extends Error {}
/** Whoever is signed in is not on the team, or no longer is. */
export class NotOnTeam extends Error {}

export interface Pulled {
  at: Moment
  rows: { [T in Table]?: Tables[T][] }
  /** How many of each there are to see now, whether or not they have changed. */
  counts: Partial<Record<Table, number>>
}

export interface Account {
  id: ID
  email: string
  /** Can use the rest of the app as well. */
  engineer: boolean
  /** Has opened their link and chosen a password. */
  joined: boolean
  open: boolean
  seen_at: Moment | null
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
  /** Add somebody. With `link`, they get one to be sent by hand; without, an email. */
  invite(who: { email: string; name: string; link: boolean }): Promise<{ id: ID; link?: string; already?: boolean }>
  /** A link for somebody who has lost theirs, or their password. */
  link(who: ID): Promise<string>
  /** Take somebody off the team, or have them back. */
  shut(who: ID, closed: boolean): Promise<void>
  /** Let them into the rest of the app, or not. */
  access(who: ID, letIn: boolean): Promise<void>
}
