// What the app that the section lives in does for it. In EProject that is src/account/Certiphase.tsx; for the
// demo it is src/demo/main.tsx.

import type { ComponentType } from 'react'
import type { Account, Backend } from './data/backend'
import type { App } from './model/access'
import type { Doc } from './model/documents'
import type { Training } from './model/training'
import type { Client, Day, ID, Job, Paying, Scene, ScenePic } from './model/types'

/** What there is on a job in EProject, to be said on the one here. Only what there is anything of. */
export interface OnIt {
  /** Certificates that have been issued there and still stand, the latest first. */
  certs?: { kind: string; on: Day | null }[]
  /** Certificates that have been started there and not issued. */
  drafts?: number
  /** The quote or the invoice that it has got to. Only for the creator. */
  paper?: Pick<Paper, 'kind' | 'number' | 'step'>
  /** Notes and observations there that are still to be dealt with. */
  open?: number
  /** What the app sees there that looks out of place and nobody has answered yet: how many, and nothing of what they are. */
  look?: number
  /** How far on the work is there, out of a hundred. */
  progress?: number
}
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
  /** The work is finished there, or has been paid for: the last day that anything was done on it, as far as that is known. */
  done?: Day
  has?: OnIt
}
/** One of the jobs on a build there, and the scene of it that is meant. */
export interface AtScene {
  job: string
  scene?: string
}
/** A quote or an invoice made in EProject. All of it is in pence. */
export interface Paper {
  id: string
  kind: 'quote' | 'invoice'
  number: string
  /** What it is for, where that has been given a name. */
  title: string
  step: 'draft' | 'sent' | 'accepted' | 'declined' | 'paid'
  /** The day it was sent or answered. For an invoice, the date on it. */
  on: Day | null
  /** Before VAT. */
  net: number
  vat: number
  /** Only for an invoice: the day it is to be paid by, what has been paid of it, and the quote that it asks for some of, before the last one asks for the rest. */
  due?: Day
  paid?: number
  of?: string
}
/** What a job here says of itself that a job there says as well. */
export interface JobSaid {
  job: Pick<Job, 'number' | 'title' | 'kind' | 'site' | 'address' | 'postcode' | 'contact' | 'contact_phone' | 'access' | 'about'>
  client: Client | undefined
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

/** What could be read of a certificate that was made with other software. It is a first guess, for whoever adds it to check. */
export interface CertRead {
  /** Empty, or null: it could not be told. */
  kind: string
  number: string
  issued: string | null
  next: string | null
  outcome: 'satisfactory' | 'unsatisfactory' | null
  client: string
  address: string
  postcode: string
  /** The PDF itself, made smaller if it was a very big one. */
  pdf: Blob
  /** The app it was completed in, where every box of it could be read: then it can become one of the company's own. */
  from?: string
}

/** A PDF that has been opened, to be looked at a page at a time. */
export interface Pdf {
  pages: number
  /** One page as a picture, with its longer side this many dots. */
  page(n: number, side: number): Promise<{ data: string; w: number; h: number }>
  close(): void
}

/** A certificate that is only in one of the two, and stays so until something is put right. */
export interface Stuck {
  id: string
  /** What it is, and whose. */
  name: string
  /** Nobody is named on it there, there is no document with it here, or it was tried and could not be done. */
  why: 'unnamed' | 'bare' | 'failed'
  /** What went wrong, where that can be said in words. */
  said?: string
  /** What it goes by there, or else here: where it is, to be put right. */
  there?: string
  here?: ID
}
/** How the two are getting on with being kept the same: customers, and certificates with whoever they are for. */
export interface Linked {
  busy: boolean
  /** When they were last gone through, and nothing was wrong. */
  at?: number
  /** Why they could not be. */
  wrong?: string
  /** How many of each are in both. */
  clients: number
  certs: number
  /** Certificates still to be copied, one way or the other. */
  left: number
  /** The ones that cannot be. One that was tried is tried again in an hour. */
  stuck: Stuck[]
  /** Deleted here since, and so not copied again. */
  gone: number
}

/** What was in the way of one, in words to be shown. `lost`: there is no copy of its PDF to be had, and it can be done with one that is chosen by hand. */
export interface NotTurned {
  why: string
  lost?: true
}
/** A certificate that is filed here, as it is asked about there. */
export interface Held {
  id: string
  /** What it goes by there, or went by. */
  there?: string
  kind: string
  /** Its PDF: which file, and where that is now. */
  file: string
  path: string
  /** That PDF as it can be opened here, from this device or else from the account. */
  pdf?: () => Promise<Blob>
}

/** A date that would suit a customer, or that they have been offered: the morning of it, the afternoon, or either. */
export interface Suits {
  day: string
  half: '' | 'am' | 'pm'
}
/** Something that a customer has requested in EProject, and that is still to be agreed. */
export interface Requested {
  id: ID
  title: string
  /** What sort of thing it is, as it is said there. */
  kind: string
  who: string
  phone: string
  place: string
  details: string
  priority: boolean
  /** It is agreed by giving it a date. What is not can only be answered there. */
  dated: boolean
  /** The dates that would suit them, the best first. */
  days: Suits[]
  /** The dates they have been offered: it is for them to choose one. */
  offers: Suits[]
  /** The date that has been agreed, and that they would like to change. */
  moving: string | null
  /** What they have been told so far. */
  answer: string
}

/** What is charged for work, as it is set in EProject. */
export interface Rates {
  /** An hour, before VAT. */
  rate_pence: number
  /** Added to what materials cost, out of a hundred. */
  markup: number
  /** Out of a hundred. Nothing: not registered for VAT. */
  vat_rate: number | null
  /** The rate of the VAT that the customer accounts for themselves, where that is how it is usually done: none is charged then. */
  reverse?: number
  /** They have been set there, and are not only what it starts with. */
  own: boolean
}

/** The AI that can be asked about what is here, and does things here when it is asked to. What it knows of the section, and what it can do in it, is in ./ai: the chat itself, and the way to whoever answers, are the app's. */
export interface Ai {
  /** How it stands: 'open', or 'strip' where it is one line along the bottom. Nothing, where whoever is signed in has not got it. The same one until something about it changes. */
  now(): { up?: 'open' | 'strip'; busy: boolean; news: boolean } | undefined
  watch(told: () => void): () => void
  open(): void
  away(): void
  /** Something on the page is to be seen: it is put away where it lies over the page, and stays where it is beside it. */
  aside(): void
  /** The chat. Where it goes is for the section to say. */
  Chat: ComponentType
  /** What it has cost, for the dashboard of whoever runs the company. Nothing is shown where none of it has been used. */
  Spent?: ComponentType
  /** Who can have it, which only whoever runs the company is asked. Each person has it or not in each of the two apps, and that is said with who they are (Account). */
  people?: {
    give(a: Account, app: App, on: boolean): Promise<void>
    /** The same in Certiphase for all of them at once, and for whoever comes later. What comes back puts each of them as they were. */
    giveAll(list: readonly Account[], on: boolean): Promise<() => Promise<void>>
    /** What it does for one of them, which Claude it is, and how much of it they can use: to be put in a page of its own. */
    For: ComponentType<{ a: Account; changed: () => void }>
    /** The same for everybody in the company who nothing else has been said of. */
    All: ComponentType<{ changed: () => void }>
  }
}

export interface Host {
  me: { id: ID; name: string; email: string; boss: boolean }
  backend: Backend
  /** The company's jobs in EProject, for whoever has it as well and is in the company there. */
  eproject?: {
    /** Customers and certificates, which go from one to the other by themselves. Only for the creator. */
    link?: {
      now(): Linked
      watch(told: () => void): () => void
      /** Go through them now. */
      go(): void
      /** Copy what was deleted here once more. */
      again(): Promise<void>
    }
    /** Certificates completed in another app, turned into the company's own: here and there, as they are the same ones. One that has been taken off there is put there again. Only for the creator. */
    own?: {
      /** What can be done with one: turned into their own, or back into the PDF it was. 'try': its PDF could not be looked at just now, and by what it is filed as it may be one from the other app. Nothing, where it is none of these. */
      look(cert: Held): Promise<'turn' | 'try' | 'back' | undefined>
      /** Which of these are only a PDF, by their ids here: whatever has been tried with them, and whether or not they are in EProject yet. What was made in EProject is their own already. */
      pdfs(certs: Held[]): string[]
      /** Whether one was completed in the other app. Nothing, where its PDF is not to be had just now. */
      check(cert: Held): Promise<boolean | undefined>
      /** Which of these were completed there and are still only a PDF, where nobody has said to leave them, by their ids here. */
      waiting(certs: Held[]): Promise<string[]>
      /** Nothing, once it is their own and its new PDF is here. Otherwise what was in the way: not every PDF is one that can be read as a whole. `pdf`: the one it is of, chosen again by hand. `look`: told how many things there are on it to be checked against the original. */
      turn(cert: Held, pdf?: Blob, look?: (n: number) => void): Promise<NotTurned | undefined>
      back(there: string): Promise<void>
      leave(certs: Held[]): Promise<void>
      /** Open one there, with a way back here kept in sight. */
      open(there: string): unknown
    }
    /** What the company charges. Only for the creator. */
    rates?(): Rates | undefined
    /** How its invoices there are to be paid: as much of it as has been put in. Only for the creator. */
    paying?(): Partial<Paying>
    jobs(): Drawn[]
    /** Told when anything in that list has changed. */
    watch?(told: () => void): () => void
    /** What has become of one that is not on that list. 'unsent': it is still only on the device that it was made on. 'coming': it is on its way to this one. It fails where there is no telling for want of a signal. Only for the creator. */
    lost?(id: string): Promise<'deleted' | 'unsent' | 'coming'>
    /** Who one of them is for, and all that is written down about them. */
    client(id: string): Promise<Pick<Client, 'name' | 'phone' | 'email' | 'address' | 'postcode'> | undefined>
    /** Open one there, with a way back here kept in sight. 'faults': at what looks out of place on it. Or at one of the jobs on it, where it is shown scene by scene. */
    open(id: string, at?: 'faults' | AtScene): unknown
    /** Draw a job up there, with the client and the address filled in. */
    make(job: Job, client: Client | undefined): Promise<string>
    /** Give a job there the number it has here. */
    number(id: string, ref: string): Promise<void>
    /** Put right what a job there says of itself, where what is said here has been changed: only that, and nothing that has been written there since. Gives the way back, or nothing where there was nothing to put right. Only for the creator. */
    change?(id: string, was: JobSaid, is: JobSaid): Promise<(() => Promise<void>) | undefined>
    /** The quotes and the invoices on one, the first made first. Only for the creator. */
    papers?(id: string): Promise<Paper[]>
    /** Every document there is: quotes, invoices, certificates, reports and drawings. The same list until something in it changes, which `watch` tells of. */
    docs?(): readonly Doc[]
    /** They are being looked at: see whether anything has been made there since. */
    look?(): void
    /** One of them as a PDF, as it would be sent now. */
    docPdf?(d: Doc): Promise<{ blob: Blob; name: string }>
    /** Open one there, with a way back here kept in sight. */
    docOpen?(d: Doc): unknown
    /** The builds themselves, each as a file that it can be opened from again, for whoever keeps them all. */
    builds?(): { id: string; name: string; ref: string; mark: string }[]
    buildFile?(id: string): Promise<{ blob: Blob; name: string }>
    certs(id: string): Promise<Issued[]>
    pdf(id: string, cert: string): Promise<{ blob: Blob; name: string }>
  }
  /** What customers have requested in EProject, and answering it from here. Once one is accepted, its job and its visit are here by themselves. Only for the creator. */
  requests?: {
    /** The same list until something in it changes. */
    now(): Requested[]
    watch(told: () => void): () => void
    /** Fetch them again. */
    look(): void
    accept(id: ID, on: Suits): Promise<void>
    offer(id: ID, dates: Suits[], words: string): Promise<void>
    /** The date stays as it was. */
    keep(id: ID): Promise<void>
    decline(id: ID): Promise<void>
    /** Open it there, with a way back here kept in sight. */
    open(id: ID): unknown
  }
  /** The AI, where the app around the section has one. Without it there is no button for it. */
  ai?: Ai
  /** Lessons for the people who work here, where the app around the section has them. Without it there is no Training page, and nothing is said of one. */
  training?: Training
  /** Go back to EProject, for whoever has it as well: theirs may be a company of its own, with nothing to do with the jobs here. */
  back?: () => void
  /** Both are named along the top of every page there, so no way back is wanted on the pages here. */
  bar?: boolean
  /** What has been said about EProject is on a page there. For whoever has it. */
  feedback?: () => void
  /** A picture from there with what has been drawn on it by hand, which is kept apart from it: the address of the one, and of the other. */
  marked?: (picture: string, on: Pick<ScenePic, 'w' | 'h' | 'marks'> & Pick<Scene, 'view'>) => Promise<string>
  /** Read what can be read of a certificate's PDF. Nothing, where it cannot be opened: it can be kept all the same. */
  readCertificate?: (pdf: File) => Promise<CertRead | undefined>
  /** Open a PDF to be read here. One that cannot be fails, with `password` where that is why, or `signal` where it is a scan that needs one the first time. Without this, one is handed over to be opened elsewhere. */
  openPdf?: (pdf: Blob) => Promise<Pdf>
  signOut(): void
  /** What the app itself has noticed going wrong in the last few minutes, to go with what somebody says about it. */
  trouble?: () => string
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
