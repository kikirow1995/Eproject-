// Where somebody had got to in a certificate they are writing. The readings are looked at on another tab and come back from
// many times over, and a long report is written over days: it opens where it was left, and not at the top.

import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { ID } from '../model/types'
import { keepSmall, readSome } from '../platform/small'

/** The part that was at the top of the screen, and how far into it that was. */
export interface Left {
  part: string
  by: number
}
const KEEP = 'eproject-cert-left'
/** For the last so many of them: after more than that nobody remembers either. */
export const MANY = 20

const keepFor = <T>(key: string, id: ID, at: T | undefined): void => {
  const others = Object.entries(readSome<T>(key)).filter(([x]) => x !== id)
  keepSmall(key, JSON.stringify(Object.fromEntries([...(at ? [[id, at] as const] : []), ...others].slice(0, MANY))))
}
export const wasLeft = (id: ID): Left | undefined => readSome<Left>(KEEP)[id]
export const keepLeft = (id: ID, at: Left | undefined): void => keepFor(KEEP, id, at)

/** The same on the quick way: the step that they were at, and those that somebody has been to. A phone closes an app by itself while the board is being tested. */
export interface StepLeft {
  at: string
  seen: string[]
}
const STEPS = 'eproject-cert-step'
export const stepLeft = (id: ID): StepLeft | undefined => readSome<StepLeft>(STEPS)[id]
export const keepStep = (id: ID, at: StepLeft): void => keepFor(STEPS, id, at)

/** Nearer to the top than this it is under the bar of the parts, or as good as there. */
const TOP = 90
/** Which part is being looked at, of all of them with how far each has gone past the top. */
export const lookedAt = (all: readonly Left[]): Left | undefined => all.findLast((x) => x.by > -TOP)

function whereIn(main: HTMLElement): Left | undefined {
  const from = main.getBoundingClientRect().top
  return lookedAt([...main.querySelectorAll('.cert-section[id]')].map((x) => ({ part: x.id, by: Math.round(from - x.getBoundingClientRect().top) })))
}

/** `on`: it can be changed and is on the screen. `top`: there is something new to be seen at the top of it. */
export function useWhereLeft(root: RefObject<HTMLElement | null>, id: ID, on: boolean, top: boolean): void {
  const first = useRef(top)
  first.current = top
  useLayoutEffect(() => {
    const main = root.current
    if (!main || !on) return
    const left = first.current ? undefined : wasLeft(id)
    const part = left && document.getElementById(left.part)
    if (part && main.contains(part)) {
      const { top, height } = part.getBoundingClientRect()
      // it may have been folded away since, or have less in it
      main.scrollTop += top - main.getBoundingClientRect().top + Math.min(left.by, Math.max(0, height - TOP))
    }
    let due = 0
    const keep = () => {
      window.clearTimeout(due)
      due = 0
      if (main.isConnected) keepLeft(id, whereIn(main))
    }
    const soon = () => {
      window.clearTimeout(due)
      due = window.setTimeout(keep, 250)
    }
    main.addEventListener('scroll', soon, { passive: true })
    return () => {
      main.removeEventListener('scroll', soon)
      if (due) keep()
    }
  }, [root, id, on])
}
