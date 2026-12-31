// What is wider than the screen opens at today, if today would be out of sight at the start of it.

import { useLayoutEffect, useRef } from 'react'

/** For what scrolls sideways. `shown` is what is on it: another month or week is put in its place again. `lead` is how much is left in sight before today. */
export function useAtNow(shown: string, lead = 0) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || el.scrollWidth <= el.clientWidth) return
    el.scrollLeft = 0
    const now = el.querySelector('.now')?.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    if (!now || now.right <= box.right) return
    // the names stay where they are at the left of it
    const names = el.querySelector('[data-names]')?.getBoundingClientRect()
    el.scrollLeft = now.left - (names?.right ?? box.left) - lead
  }, [shown, lead])
  return ref
}
