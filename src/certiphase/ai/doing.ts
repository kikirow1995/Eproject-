// What everything that the AI can do here is given, and what it gives back.

import type { All } from '../model/types'

/** What came of something. */
export interface Did {
  /** For Claude: what was done, with the days, the hours and the amounts as they are now, and what is left to say about it. As a function it is not put into words until the account has answered: the number of a new job is the account's to give. */
  text: string | (() => string)
  /** For whoever is looking, in a few words: the line that it has under the answer. */
  did?: string | (() => string)
  /** What it was done to, for the button that opens it (made.ts). */
  made?: string
  pics?: { data: string }[]
}
/** One of the pictures that they have sent in the chat. */
export interface SentOne {
  key: string
  /** Which of its message it is, the first being 1. */
  n: number
  name: string
  /** What they called it. */
  label: string
  note: string
}
/** What only the app around it can give. */
export interface Means {
  /** What was sent in the chat lately: those of each message together, the last message first. */
  sent: () => Promise<SentOne[][]>
  file: (key: string) => Promise<Blob | undefined>
  /** As many as there are, on as few pictures as they can be seen on, for Claude to look at. `says`: what is written over each where several are on one. */
  look: (of: { blob: Blob; says: string }[]) => Promise<{ data: string }[]>
  /** A page has been opened for them: the chat makes way, where it lies over it. */
  aside?: () => void
}
/** All that was done for one thing that they asked for. Each has what was said of it, and the ways back of everything that it took, the first of them first. */
export interface Lot {
  done: { did: string; ways: (() => void)[] }[]
}
export interface Doing {
  /** Everything there is, as it is at this moment. */
  all: () => All
  means: Means
  /** The way back of something that has just been done. Where the rest of it turns out not to be possible they are all gone through, the last one first, so that nothing is half done. */
  back: (way: () => void) => void
}
export type Tool = (x: Record<string, unknown>, d: Doing) => Did | Promise<Did>
