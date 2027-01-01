// What is going on in the scene of a job that is up on the drawing, over and above what is kept of it: where its words have been
// put, where the view came to rest, and what is being asked. By itself, because the plan, a wall and 3D go by it (see scenes.ts).

import { create } from 'zustand'
import type { About, ID, Looked, PanelPlaces } from '../model/types'

export interface SceneNow {
  /** Where the words are, once they have been put down somewhere: what is looked at is kept clear of them. */
  box?: string
  /** Folded away to their heading. */
  folded?: boolean
  /** Where somebody who is only going through it has put them, until they come to a scene with a place of its own for them. */
  mine?: PanelPlaces
  /** The scene that has just been made, until it is left: what it is looked at from goes by what is done in it. */
  fresh?: ID
  /** The scene that `rest` is of, and where the view came to rest when it was gone to. */
  at?: ID
  rest?: Looked
  /** And where its words were then. */
  restBox?: string
  /** The view has been moved from there. */
  moved?: boolean
  /** Something is being asked: which readings of a thing, or what is to go in a place. */
  asking?: { t: 'reading'; on: About } | { t: 'place'; id: ID }
  /** One of its photos, up large. */
  photo?: ID
  /** A picture is being taken, or the scene is on its way. */
  busy?: boolean
}
export const useScene = create<SceneNow>(() => ({}))

let away: (() => void) | undefined
/** What puts the scene that is up away, for Escape and for going back: both of those are here before any job is. */
export const putSceneAway = (): (() => void) | undefined => away
export function beScene(close: () => void): () => void {
  away = close
  return () => {
    if (away === close) away = undefined
  }
}

/** What is being typed in it just now, and would otherwise wait for a pause: each of them goes in when it is asked to. */
const typing = new Set<() => void>()
export function beTyped(keep: () => void): () => void {
  typing.add(keep)
  return () => void typing.delete(keep)
}
export const keepTyped = (): void => {
  for (const keep of [...typing]) keep()
}

/** Nothing of the one before is left for the next. */
export const clearScene = (x: Partial<SceneNow> = {}): void => useScene.setState({ fresh: undefined, at: undefined, rest: undefined, moved: undefined, asking: undefined, photo: undefined, mine: undefined, ...x })
