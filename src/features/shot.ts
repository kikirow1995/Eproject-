// A picture taken for a step of an explained job, between the view it was taken of and the sheet it is put in words on. By
// itself, because the frame of the app has to know when there is one (see explaining.ts).

import { create } from 'zustand'
import type { ExplainStep } from '../model/types'
import type { Picture } from '../platform/pictures'

/** A picture that has just been taken, on its way to being a step. */
export type Shot = Omit<ExplainStep, 'id' | 'pic' | 'w' | 'h' | 'words' | 'done'> & { pic: Picture }
export const useShot = create<{ shot?: Shot; busy?: boolean }>(() => ({}))
export const dropShot = (): void => useShot.setState({ shot: undefined })
