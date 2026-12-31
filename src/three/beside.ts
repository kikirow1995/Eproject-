// What lies over the 3D for a while and takes a good part of it: the view goes to the middle of what that leaves, and has to know when.

import { whenSettled } from '../plan/clear'

/**
 * Say so whenever something over the view has come up, is another size or has gone again. `what`: how it is found in the page. It may be a
 * while in coming, as a menu does whose part of the app is only fetched when it is first wanted.
 */
export function watchOver(view: Element | null, what: string, tell: () => void): () => void {
  const page = view?.closest('.workspace')
  if (!page) return () => {}
  let seen: Element | null = null
  const size = new ResizeObserver(tell)
  const look = () => {
    const now = page.querySelector(`:scope > ${what}`)
    if (now === seen) return
    if (seen) size.unobserve(seen)
    seen = now
    if (now) size.observe(now)
    else tell()
  }
  const kids = new MutationObserver(look)
  kids.observe(page, { childList: true })
  look()
  const stop = whenSettled(tell)
  return () => {
    stop()
    kids.disconnect()
    size.disconnect()
  }
}
