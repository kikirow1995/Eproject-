// What the app that the section lives in does for it. In EProject that is src/account/Certiphase.tsx; for the
// demo it is src/demo/main.tsx.

import type { Backend } from './data/backend'
import type { Client, ID, Job } from './model/types'

/** A job drawn up in EProject. */
export interface Drawn {
  id: string
  name: string
  ref: string
  client: string
  address: string
  postcode: string
  updated: number
  /** Only an example that comes with the app. */
  sample?: boolean
}
/** A certificate that has been issued in EProject. */
export interface Issued {
  id: string
  kind: string
  number: string
  issued: string | null
  next: string | null
  outcome: 'satisfactory' | 'unsatisfactory' | null
}

export interface Host {
  me: { id: ID; name: string; email: string; boss: boolean }
  backend: Backend
  /** The rest of the app, for whoever has it as well. */
  eproject?: {
    /** Go back to it. */
    back(): void
    jobs(): Drawn[]
    /** Who one of them is for, and all that is written down about them. */
    client(id: string): Promise<Pick<Client, 'name' | 'phone' | 'email' | 'address' | 'postcode'> | undefined>
    /** Open one there, with a way back here kept in sight. */
    open(id: string): unknown
    /** Draw a job up there, with the client and the address filled in. */
    make(job: Job, client: Client | undefined): Promise<string>
    /** Give a job there the number it has here. */
    number(id: string, ref: string): Promise<void>
    certs(id: string): Promise<Issued[]>
    pdf(id: string, cert: string): Promise<{ blob: Blob; name: string }>
  }
  signOut(): void
  /** Change their own password. Not where there is no such thing. */
  password?: (to: string) => Promise<void>
  /** The address of the team's own way in, to tell people. */
  door?: string
  /** Putting it on a phone as an app of its own, and how this one goes about it. */
  install?: { now(): 'installed' | 'prompt' | 'ios' | 'embedded' | 'manual'; go(): Promise<boolean> }
  /** Handing a file over, where the browser's own way of saving one will not do. */
  save?: (blob: Blob, name: string) => Promise<void>
  /** The colours it is shown in now, and changing them for the whole app. */
  theme?: { now(): 'light' | 'dark'; set(to: 'light' | 'dark'): void }
  /** Only in the demo: be somebody else. */
  be?: (who: ID) => void
}
