// What people say about the app itself: something that is wrong with it, an idea, or something that could be better. It is kept
// with what is said in EProject, so the creator has one list of it.

import type { ID, Moment } from './types'

export type FeedbackKind = 'problem' | 'idea' | 'improvement' | 'question'
export const KINDS: Record<FeedbackKind, { name: string; ask: string; hint: string }> = {
  idea: { name: 'Idea', ask: 'What is your idea?', hint: 'Something new that you would like the app to do.' },
  improvement: { name: 'Improvement', ask: 'What could be better?', hint: 'Something the app does already that could be easier, clearer or quicker.' },
  problem: { name: 'Bug', ask: 'What went wrong?', hint: 'Say what you pressed, what happened, and what you expected to happen.' },
  question: { name: 'Question', ask: 'What would you like to know?', hint: '' },
}
/** The ones there are to choose from here. */
export const ASKED: FeedbackKind[] = ['idea', 'improvement', 'problem']

export type Step = 'new' | 'looking' | 'done' | 'no'
export const STEPS: Record<Step, { name: string; look?: 'good' | 'warn' | 'info' }> = {
  new: { name: 'New', look: 'info' },
  looking: { name: 'In progress', look: 'warn' },
  done: { name: 'Completed', look: 'good' },
  no: { name: 'Not planned' },
}
export const isOpen = (x: Pick<Feedback, 'status'>): boolean => x.status === 'new' || x.status === 'looking'

/** As it is written, and sent. */
export interface Said {
  id: ID
  kind: FeedbackKind
  words: string
  place: string
  /** What it was being used on, and what the app itself had noticed going wrong. */
  device: string
  trouble: string
  made_at: Moment
}
export interface Feedback extends Said {
  user_id: ID
  pictures: number
  status: Step
  talk: { by: 'them' | 'creator'; at: Moment; words: string }[]
  sent_at: Moment
  new_to_creator: boolean
  new_to_them: boolean
}
/** The most pictures with one. */
export const MOST = 4
/** Which app it is about, in front of the page: the list has both in it. */
const HERE = 'Certiphase'
export const placed = (page: string): string => (page ? `${HERE}: ${page}` : HERE)
/** It is about this app. The rest is about EProject, whoever said it. */
export const isOurs = (x: Pick<Feedback, 'place'>): boolean => /^Certiphase(:|$)/.test(x.place)
/** The page it is about: where that is one of EProject's, it says so. */
export const pageOf = (place: string): string => (isOurs({ place }) ? place.replace(/^Certiphase(: |$)/, '') : ['EProject', place].filter(Boolean).join(': '))

/** The kind of device, in a few words: enough to go and look for a fault on the same kind. */
export function deviceNow(): string {
  if (typeof navigator === 'undefined') return ''
  const on = /iPhone|iPad|Android|Windows|Macintosh|Linux/.exec(navigator.userAgent)?.[0].replace('Macintosh', 'Mac') ?? 'Unknown device'
  const by = /Edg|Firefox|CriOS|Chrome|Safari/.exec(navigator.userAgent)?.[0].replace('Edg', 'Edge').replace('CriOS', 'Chrome') ?? ''
  return [on, by, `${innerWidth} × ${innerHeight}`, matchMedia('(display-mode: standalone)').matches && 'installed'].filter(Boolean).join(', ')
}
