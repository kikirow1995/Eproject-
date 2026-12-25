// Things worth waiting for until they are nearly on screen: a page of a PDF, a picture that has to be fetched.

import { type RefObject, useEffect, useRef, useState } from 'react'

const scrollerOf = (el: Element): Element | null => {
  for (let up = el.parentElement; up; up = up.parentElement) if (/auto|scroll/.test(getComputedStyle(up).overflowY)) return up
  return null
}

/** Whether it has been within a screenful or so of being seen yet. `already`: no need to wait for this one. */
export function useNear<T extends Element>(already = false): [RefObject<T | null>, boolean] {
  const box = useRef<T>(null)
  const [near, setNear] = useState(already)
  useEffect(() => {
    const el = box.current
    if (!el || near) return
    // measured against whatever it scrolls in: against the screen, nothing outside that box ever counts as near
    const seen = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { root: scrollerOf(el), rootMargin: '120% 0px' })
    seen.observe(el)
    return () => seen.disconnect()
  }, [near])
  return [box, near]
}
