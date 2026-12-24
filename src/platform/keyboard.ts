// The keyboard of a phone lies over the page: on most of them the page is not told, and whatever
// was along the bottom — the buttons of a dialog, the end of a list — is left underneath it with no
// way to reach it. What can be seen is measured here instead, and the app is made to fit in that.

/** With less than this left above the keyboard, a dialog has no room for a heading and buttons that stay put. */
const LOW = 340

const typing = () => {
  const el = document.activeElement
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable) || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'button', 'color', 'file'].includes(el.type))
}

/** What is left to see, or nothing when all of the page is there. */
export function leftToSee(full: number, seen: { height: number; offsetTop: number; scale: number } | null | undefined, typed: boolean): { top: number; height: number; low: boolean } | undefined {
  // zoomed in with two fingers, less is seen as well, and that is not the keyboard
  if (!seen || !typed || seen.scale > 1.05 || full - seen.height < 110) return undefined
  return { top: Math.max(0, Math.round(seen.offsetTop)), height: Math.round(seen.height), low: seen.height < LOW }
}

export function watchKeyboard(): void {
  const vv = window.visualViewport
  if (!vv) return
  const root = document.documentElement
  let was = ''
  const fit = () => {
    const left = leftToSee(root.clientHeight, vv, typing())
    const now = left ? `${left.top}/${left.height}` : ''
    if (now === was) return
    const first = !was && !!left
    was = now
    root.classList.toggle('kb', !!left)
    root.classList.toggle('kb-low', !!left?.low)
    if (left) {
      root.style.setProperty('--seen-t', `${left.top}px`)
      root.style.setProperty('--seen-h', `${left.height}px`)
    } else {
      root.style.removeProperty('--seen-t')
      root.style.removeProperty('--seen-h')
    }
    // everything has just moved up: the box being typed in comes with it
    if (first) requestAnimationFrame(() => document.activeElement?.scrollIntoView({ block: 'nearest' }))
  }
  vv.addEventListener('resize', fit)
  vv.addEventListener('scroll', fit)
  window.addEventListener('focusin', () => window.setTimeout(fit, 50))
  window.addEventListener('focusout', () => window.setTimeout(fit, 50))
}
