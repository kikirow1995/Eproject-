// Which side of the app a chat is on, as its panel needs to know it: what is going on in it, what it is made to do, and how it is put
// up, put away and asked about there. The panel itself (Panel.tsx) is the same for both.

import { createContext, useContext } from 'react'
import type { StoreApi, UseBoundStore } from 'zustand'
import type { Engine } from './engine'
import type { Holding } from './holding'
import type { AiState, Can } from './state'

export interface Front {
  store: UseBoundStore<StoreApi<AiState>>
  engine: Engine
  hold: Holding
  /** What whoever is signed in can have of it. Undefined: it could not be asked. */
  look: () => Promise<Can | undefined>
  open: () => void
  close: () => void
  /** Out of the way: a line of it while something is going on, or none of it. */
  away: () => void
  toast: (words: string) => void
  /** Ask before something that cannot be taken back. Nothing is done where they think better of it. */
  ask: (x: { title: string; words: string; yes: string; bad?: boolean; act: () => void }) => void
  /** Something else is open over the page: what is pressed on the keyboard is for that. */
  under: () => boolean
  /** What Back on a phone does while the panel lies over the page. Nothing: it is for the page. */
  useBack: (back: (() => void) | undefined) => void
  /** The way to what goes by these words there, where it is a page or something else that can be gone to. */
  useWays: () => (words: string) => (() => void) | undefined
}

export const FrontOf = createContext<Front | undefined>(undefined)
export function useFront(): Front {
  const front = useContext(FrontOf)
  if (!front) throw new Error('The chat has been drawn without saying which side of the app it is on.')
  return front
}

/** What is going on, in two or three words. */
export function useDoing(): string | undefined {
  const { store: useChat } = useFront()
  const busy = useChat((s) => s.busy)
  const doing = useChat((s) => s.doing)
  const gone = useChat((s) => s.gone)
  if (!busy) return undefined
  if (busy === 'sending') return gone ? `Sending the pictures: ${gone[0]} of ${gone[1]}` : 'Sending'
  return { thinking: 'Thinking', writing: 'Writing', doing: doing ?? 'Working on it', there: 'Your other device is doing this', stopping: 'Stopping', line: 'Waiting for signal' }[busy]
}
