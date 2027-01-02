// The chat with the AI, as the rest of the app needs to know of it: whether it is there for whoever is signed in, whether it
// is up, and what is going on in it. Small, because every page asks. What does the work is in chat.ts, which is only fetched
// when somebody opens it.

import { create } from 'zustand'
import type { Why } from '../../supabase/functions/_shared/chatSay'
import { type Effort, type Open, USUAL } from '../../supabase/functions/_shared/models'
import { type Standing, useAccount } from '../account/state'
import { isAside, useStore } from '../model/store'
import { keep, kept } from '../platform/kept'
import { useTry } from '../try/state'
import type { Sketch } from './sketch'

/** What the server says somebody can have. */
export interface Can {
  /** It has been set up: there is a key for it. */
  on: boolean
  /** It is for whoever is signed in. */
  may: boolean
  /** Which of the two apps that is about, where it was asked about the company's. A server from before there was one there does not say. */
  side?: 'certiphase'
  /** It comes out of their credit, or their company's. */
  pays?: boolean
  /** They are the one who can put more in. */
  owner?: boolean
  /** What they have that has been paid for and not used, in pence. Below nothing: what has been used and not paid for yet. */
  pence?: number
  /** Why nothing can be asked just now, and the same in words for them. */
  why?: Why | null
  said?: string | null
  /** Which Claude they can choose, and how hard each can think. Nothing: all of it. */
  open?: Open | null
  /** What it does not do for them, by its name in supabase/functions/_shared/skills.ts. */
  off?: string[]
  /** For whoever pays: what has been used this week, the most that can be, in pence, and whether there is a card that it is taken from. */
  week?: number
  limit?: number
  card?: boolean
  /** As the server said it before each could be locked by itself. */
  models?: string[]
  efforts?: Effort[]
}
/** Whether it does this for them: the creator can switch any of it off for somebody. */
export const does = (can: Can | undefined, skill: string): boolean => !can?.off?.includes(skill)

export type PicKind = 'photo' | 'plan' | 'sketch' | 'page' | 'view'
/** A picture that went with what was said. */
export interface Pic {
  id: string
  name: string
  label: string
  note: string
  kind: PicKind
  read: string
  thumb: string
}
/** One that is going to. The picture itself is kept on the device under its key until it has gone. */
export interface Att extends Omit<Pic, 'id'> {
  key: string
  w: number
  h: number
  /** Its number at Anthropic, once it is there. */
  id?: string
  /** What was drawn by hand, to go on with. */
  sketch?: Sketch
}
export interface Draft {
  words: string
  pics: Att[]
}

/** A line of the chat. */
export interface Said {
  id: number
  at: string
  who: 'you' | 'ai' | 'did' | 'note'
  words: string
  /** `made`: which one in their library was made or changed. */
  more?: { files?: Pic[]; name?: string; wrong?: boolean; dropped?: boolean; made?: string } | null
}
export interface ChatLine {
  id: string
  title: string
  status: 'idle' | 'working' | 'asking'
  device: string | null
  pence: number
  job_name: string
  model: string
  effort: string
  last_at: string
}

/** What is being waited for: the pictures to go, an answer, something being done here, or on another device. */
export type Busy = 'sending' | 'thinking' | 'writing' | 'doing' | 'there' | 'stopping' | 'line'
/** What was asked for last, and what has been done to the job for it. */
export interface Turn {
  /** The job it is about: nothing is done to any other. */
  job?: string
  /** The job as it was before any of it, and how many steps have been taken since. */
  before?: unknown
  steps: number
  /** They changed something themselves in the middle of it, so it is not one thing to take back. */
  mixed?: boolean
  /** Something was built or changed, so there is something to look at. */
  made?: boolean
  /** And it is to be seen on the drawing itself, which a job is not: that has a way to it of its own. */
  drawn?: boolean
}

export interface AiState {
  can?: Can
  /** `open`: there beside the page, or over it. `strip`: a line of it, with the page in sight. */
  up?: 'open' | 'strip'
  chat?: string
  title: string
  said: Said[]
  /** They are being fetched. */
  opening?: boolean
  busy?: Busy
  doing?: string
  /** How many of the pictures have gone, of how many. */
  gone?: [number, number]
  /** What is being written, as it comes. */
  coming?: { id: string; text: string }
  turn?: Turn
  list?: ChatLine[]
  draft: Draft
  /** Why the last thing did not go, and whether it may be going on all the same and can be looked for. */
  trouble?: string
  again?: boolean
  /** When what is going on was begun. */
  since?: number
  /** What the chat has come to so far, and what the last answer did, in pence. */
  spent?: { all: number; last?: number }
  /** It finished while they were not looking. */
  news?: boolean
  model: string
  effort: Effort
}

const pick = kept<{ model: string; effort: Effort }>('ai-pick') ?? USUAL
export const useAi = create<AiState>(() => ({ title: '', said: [], draft: { words: '', pics: [] }, ...pick }))

const KEEP = (): string => `ai:${useAccount.getState().me?.id ?? ''}`
export function setCan(can: Can): void {
  useAi.setState({ can })
  // what is so in a demo is not so once it is over
  if (!isAside()) keep(KEEP(), { on: can.on, may: can.may })
}

/** Whether there is a way to it on the page, as far as is known. The creator has one before it has been set up, to be told how to. Anybody can do without it. `trying`: there is one that is made up, for those who are (pretend.ts). In a demo there is none. */
const asked = (me: Standing | undefined, off: boolean, can: Can | undefined, trying: boolean): boolean => {
  if (!me || (me.madeUp && !trying) || off || me.role === 'employee') return false
  if (me.role === 'creator') return true
  // switched off for them since it was last asked what they can have
  if (me.ai && !me.ai.eproject) return false
  const last = can ?? kept<Can>(`ai:${me.id}`)
  return !!me.may && !!last?.on && !!last.may
}
export const canAsk = (): boolean => asked(useAccount.getState().me, !!useStore.getState().settings.noAi, useAi.getState().can, !!useTry.getState().on)
export function useAsk(): boolean {
  const me = useAccount((s) => s.me)
  const off = useStore((s) => !!s.settings.noAi)
  const trying = useTry((s) => !!s.on)
  return asked(me, off, useAi((s) => s.can), trying)
}

// the app asks what somebody can have a moment after they sign in. Nobody signs in to be tried out, so for them it is asked as each comes
// in, and again as what they pay for changes. The two who are only seen in the company's own part have none of it there
const forThem = (): void => {
  const { on } = useTry.getState()
  const { me } = useAccount.getState()
  if (on && on !== 'employee' && on !== 'certiphase' && me?.madeUp && me.may) void import('./ask').then((m) => m.lookForAi()).catch(() => {})
}
useTry.subscribe((s, was) => void (s.on !== was.on && forThem()))
useAccount.subscribe((s, was) => void (s.me !== was.me && forThem()))

/** Bring it up, or put it away again. */
export const openAi = (): void => useAi.setState({ up: 'open', news: false })
export const closeAi = (): void => useAi.setState({ up: undefined })
/** Down to a line of it, where there is not the room for it and for the page. */
export const stripAi = (): void => useAi.setState((s) => (s.up === 'open' ? { up: 'strip' } : {}))
/** Out of the way: a line of it while something is going on, or none of it. */
export const putAway = (): void => useAi.setState((s) => ({ up: s.busy ? 'strip' : undefined }))
/** The app was closed in the middle of something, and it can be gone on with. */
export const unfinished = (): boolean => !!kept(`ai-now:${useAccount.getState().me?.id ?? ''}`)

/** Beside the page, where there is room for both; over the right-hand side of it; or, on a phone, over all of it. */
export const BESIDE = '(min-width: 1280px) and (min-height: 521px)'
export const besidePage = (): boolean => window.matchMedia(BESIDE).matches
