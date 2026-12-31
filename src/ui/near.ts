// Things worth waiting for until they are nearly on screen: a page of a PDF, a picture that has to be fetched.

import { type RefObject, useEffect, useRef, useState } from 'react'

/** What each box was found to scroll in, for as long as one lot of things is being put on a page: the hundreds of photos of a big job all ask at once, and the browser is slow to say. */
const looked = new Map<Element, Element | null>()
const scrollerOf = (el: Element): Element | null => {
  const up = el.parentElement
  if (!up) return null
  const had = looked.get(up)
  if (had !== undefined) return had
  if (!looked.size) queueMicrotask(() => looked.clear())
  const is = /auto|scroll/.test(getComputedStyle(up).overflowY) ? up : scrollerOf(up)
  looked.set(up, is)
  return is
}

/** One watch for all that scroll in the same box, and who is to be told about each: one for every photo took longer than drawing them. */
const watches = new Map<Element | null, { seen: IntersectionObserver; tell: Map<Element, () => void> }>()

/** Say when it has come within a screenful or so of being seen. Gives back what stops it. */
export function watch(el: Element, near: () => void): () => void {
  // measured against whatever it scrolls in: against the screen, nothing outside that box ever counts as near
  const root = scrollerOf(el)
  let w = watches.get(root)
  if (!w) {
    const tell = new Map<Element, () => void>()
    w = { tell, seen: new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && tell.get(e.target)?.()), { root, rootMargin: '120% 0px' }) }
    watches.set(root, w)
  }
  const { seen, tell } = w
  tell.set(el, near)
  seen.observe(el)
  return () => {
    seen.unobserve(el)
    tell.delete(el)
    if (tell.size) return
    seen.disconnect()
    if (watches.get(root)?.seen === seen) watches.delete(root)
  }
}

/** Whether it has been within a screenful or so of being seen yet. `already`: no need to wait for this one. */
export function useNear<T extends Element>(already = false): [RefObject<T | null>, boolean] {
  const box = useRef<T>(null)
  const [near, setNear] = useState(already)
  useEffect(() => {
    if (box.current && !near) return watch(box.current, () => setNear(true))
  }, [near])
  return [box, near]
}
