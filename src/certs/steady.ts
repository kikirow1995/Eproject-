import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { howFar } from '../platform/opening'

/** What is taken to be in use, the smallest first: a box, the heading of a line or of a part, or whatever else stands in a part. */
const THING = '[data-f], .cx-rowhead, .cx-part, .cert-section > *'

/**
 * What somebody is using stays where it is on the screen, whatever comes or goes above it: a part that was not asked for
 * before, the chips under a box that has been left, an observation that moves up as it is given another code. Otherwise the
 * next press lands on something else. Not every browser does this by itself, and those that do go by whatever is at the top of
 * the screen, so for as long as something is in use and in sight it is done here, and theirs is off: the two would add up.
 */
export function useSteady(root: RefObject<HTMLElement | null>, /** Whether it is on the screen at all just now. */ drawn = true): void {
  useEffect(() => {
    const main = root.current
    if (!main) return
    let using: { el: Element; y: number } | undefined
    const place = (el: Element) => el.getBoundingClientRect().top + main.scrollTop
    const letGo = () => {
      using = undefined
      main.style.overflowAnchor = ''
      seen.disconnect()
    }
    const seen = new IntersectionObserver((list) => !list[list.length - 1].isIntersecting && letGo(), { root: main })
    const touch = (e: Event) => {
      const el = (e.target as Element).closest?.(THING)
      if (!el || !main.contains(el)) return letGo()
      if (using?.el !== el) {
        letGo()
        seen.observe(el)
      }
      using = { el, y: place(el) }
      main.style.overflowAnchor = 'none'
    }
    // told of it before anything of the change has been drawn
    const changed = new MutationObserver(() => {
      if (!using) return
      if (!using.el.isConnected) return letGo()
      const moved = place(using.el) - using.y
      if (Math.abs(moved) < 1) return
      main.scrollTop += moved
      using.y += moved
    })
    changed.observe(main, { childList: true, subtree: true, characterData: true })
    const on = ['pointerdown', 'focusin', 'keydown'] as const
    for (const x of on) main.addEventListener(x, touch, true)
    return () => {
      letGo()
      changed.disconnect()
      for (const x of on) main.removeEventListener(x, touch, true)
    }
  }, [root, drawn])
}

/**
 * How far to slide a table for a box in it that was at `was` and is now from `left` to `right` to be there again: not over the
 * edge at `to`, nor under what stays in sight up to `from`. One wider than what is between them is seen from its beginning.
 */
export const howFarAlong = (was: number, left: number, right: number, from: number, to: number): number => left - Math.max(from, Math.min(was, to - (right - left)))

/**
 * Draws a table again with columns of another width once whatever is being pressed has been let go of. A box is left by pressing
 * the next thing, and a mark that has moved from under the finger by the time it is lifted is not pressed. The one that was
 * pressed or gone to then stays where it is, as far as there is room for it beside the columns that stay in sight.
 */
export function useWidening(root: RefObject<HTMLElement | null>, draw: () => void): () => void {
  const now = useRef({ held: false, box: null as Element | null, draw })
  now.current.draw = draw
  useEffect(() => {
    const press = (e: Event) => Object.assign(now.current, { held: true, box: (e.target as Element).closest?.('[data-pos]') })
    const letGo = () => void (now.current.held = false)
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('pointerup', letGo, true)
    window.addEventListener('pointercancel', letGo, true)
    return () => {
      window.removeEventListener('pointerdown', press, true)
      window.removeEventListener('pointerup', letGo, true)
      window.removeEventListener('pointercancel', letGo, true)
    }
  }, [])
  return useCallback(() => {
    const widen = () => {
      if (!root.current) return
      // not every browser gives a mark that is pressed the keyboard
      const at = document.activeElement
      const box = at && at !== document.body ? at.closest('[data-pos]') : now.current.box
      const wrap = box && root.current.contains(box) ? box.closest('.table-wrap') : null
      const was = box?.getBoundingClientRect().left ?? 0
      flushSync(now.current.draw)
      if (!wrap || !box?.isConnected) return
      const [w, b] = [wrap.getBoundingClientRect(), box.getBoundingClientRect()]
      wrap.scrollLeft += howFarAlong(was, b.left, b.right, w.left + (parseFloat(getComputedStyle(box).scrollMarginInlineStart) || 0), w.right - 8)
    }
    const wait = () => void window.setTimeout(widen)
    if (now.current.held) window.addEventListener('pointerup', wait, { once: true, capture: true })
    else wait()
  }, [root])
}

/**
 * What is offered for a box is there to save typing, and it is under the box, where a phone's keyboard comes up: the box is
 * left just clear of the keyboard, and what is offered is behind it. So while one is up the two are kept in sight together,
 * for a box that is come to as for the one in use when the keyboard takes its share of the screen.
 */
export function useOffered(root: RefObject<HTMLElement | null>, drawn = true): void {
  useEffect(() => {
    const main = root.current
    if (!main) return
    const look = () => {
      const box = document.activeElement
      if (!box || !main.contains(box) || !document.documentElement.classList.contains('kb')) return
      const all = box.closest('.field, .cx-beside, .cx-more') ?? box
      // in a table it is under the whole line of boxes that this one is on
      const under = (box.closest('[data-pos]') && box.closest('.card')?.querySelector('.cx-cellchips')) || all
      const page = main.getBoundingClientRect()
      const { top } = all.getBoundingClientRect()
      // one that has been scrolled away from is left where it is
      if (top < page.bottom) main.scrollTop += howFar(top, under.getBoundingClientRect().bottom, page.top + (parseFloat(getComputedStyle(main).scrollPaddingTop) || 0), page.bottom)
    }
    // what is offered is drawn when the box is told that it is the one in use
    const come = () => void requestAnimationFrame(look)
    // and the box itself may only be brought clear of the keyboard a moment after there is less room (see keyboard.ts)
    const room = new ResizeObserver(() => {
      look()
      come()
    })
    room.observe(main)
    main.addEventListener('focusin', come)
    return () => {
      room.disconnect()
      main.removeEventListener('focusin', come)
    }
  }, [root, drawn])
}
