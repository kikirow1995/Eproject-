// Rows that run on to the side: the filters over a list, the places of a job, the pictures of the building parts. A finger moves them along,
// and so do two on a trackpad. A mouse has only a wheel that goes up and down, and what lay beyond the edge could not be got at with it: over
// such a row the wheel moves the row. A page that is on its way down is not stopped by a row that comes under the pointer.

/** How long after its last turn the wheel is still on the same way, milliseconds. */
const ON_ITS_WAY = 350
/** Higher than this it is not a row but a table or a drawing, and the page is what moves. */
const ROW = 140

/**
 * What a turn of the wheel over a row moves. `row`: the row. `none`: nothing, as the row has just come to its end and the page is not to run off
 * after it. `page`: whatever it would have moved without this.
 */
export function wheelMoves(e: { /** How far it was turned down. */ down: number; /** And to the side: a trackpad, or a wheel that can. */ across: number; /** What the browser says of it in the steps of a wheel, of which each is 120. */ steps?: number }, at: { left: number; most: number; /** Something round the row goes up and down. */ inPage: boolean; /** Since the last turn. */ gap: number; /** That moved this row as well. */ same: boolean }): 'row' | 'none' | 'page' {
  if (!e.down || Math.abs(e.across) >= Math.abs(e.down)) return 'page'
  // two fingers up and down on a trackpad are meant for the page, where there is one to move: they can go to the side as well
  if (at.inPage && (!e.steps || e.steps % 120)) return 'page'
  const going = at.gap < ON_ITS_WAY
  if (at.inPage && going && !at.same) return 'page'
  if (e.down > 0 ? at.left < at.most - 1 : at.left > 1) return 'row'
  return going && at.same ? 'none' : 'page'
}

const goes = (way: string) => way === 'auto' || way === 'scroll'
/** The row that something is in, if it is one that has more to it than is seen. */
function rowOf(from: EventTarget | null): HTMLElement | undefined {
  for (let el = from instanceof Element ? from : null; el && el !== document.body; el = el.parentElement) {
    if (!(el instanceof HTMLElement) || el.scrollWidth <= el.clientWidth + 1) continue
    if (goes(getComputedStyle(el).overflowX)) return el.clientHeight <= ROW && el.scrollHeight <= el.clientHeight + 1 && !el.querySelector('table') ? el : undefined
  }
  return undefined
}
const inPage = (row: Element) => {
  for (let el = row.parentElement; el; el = el.parentElement) if (el.scrollHeight > el.clientHeight + 1 && goes(getComputedStyle(el).overflowY)) return true
  return false
}

/** From now on, for every such row there is. Only the one under the pointer is listened to, so that a page goes up and down as smoothly as it did. `first`: where the mouse was seen, as it may be over a row already. */
export function watchWheel(first?: PointerEvent): void {
  let row: HTMLElement | undefined
  let moved: HTMLElement | undefined
  let [last, gap] = [0, Infinity]
  window.addEventListener('wheel', () => ([gap, last] = [performance.now() - last, performance.now()]), { capture: true, passive: true })
  const turn = (e: WheelEvent) => {
    const el = e.currentTarget as HTMLElement
    if (e.ctrlKey || e.shiftKey) return
    const to = wheelMoves({ down: e.deltaY, across: e.deltaX, steps: (e as { wheelDeltaY?: number }).wheelDeltaY }, { left: el.scrollLeft, most: el.scrollWidth - el.clientWidth, inPage: inPage(el), gap, same: moved === el })
    moved = to === 'page' ? undefined : el
    if (to === 'page') return
    e.preventDefault()
    // some browsers count in lines
    if (to === 'row') el.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 30 : 1)
  }
  const over = (e: PointerEvent) => {
    const now = e.pointerType === 'mouse' ? rowOf(e.target) : undefined
    if (now === row) return
    row?.removeEventListener('wheel', turn)
    row = now
    row?.addEventListener('wheel', turn, { passive: false })
  }
  window.addEventListener('pointerover', over, { passive: true })
  if (first) over(first)
}
