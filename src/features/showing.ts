// Work shown on the drawing before any of it is done, and the quote for it: to one from the other, wherever they are.

import { paperId } from '../model/papers'
import { plural } from '../model/ops'
import { addProposal, paperOf, setProposed, unquoted, waitingPaper } from '../model/quotefor'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { wishesOf } from '../model/wishes'
import { took, tradeNext } from './papers'

const st = () => useStore.getState()

/** To the quote, with a way straight back to the drawing. */
export const seeQuote = (paper: ID): void => st().jump({ tab: 'more', moreView: 'prices', pricePage: 'quote', paperId: paper })

/** To the drawing in 3D: to one of them, or with something in hand to show where it goes. */
export function showIt(id?: ID): void {
  const { jump, goTo } = st()
  jump({ tab: 'model', mode: '3d', round: false, panel: 'none', operate: false, selection: null, tool: id ? 'select' : 'wish' })
  if (id) goTo({ t: 'wish', id })
}

/** What is shown and on no quote yet goes on one: on the last one made for work like it, as long as that has not gone, or on a new one. Then to the quote. */
export function quoteThem(): void {
  const p = st().project
  if (!p) return
  const fresh = unquoted(p).map((w) => w.id)
  if (!fresh.length) {
    const on = wishesOf(p).flatMap((w) => paperOf(p, w.id) ?? [])[0]
    return on ? seeQuote(paperId(on)) : st().toast('Say what it is that you are proposing first.')
  }
  const had = waitingPaper(p)
  const t = tradeNext()
  let id: ID | undefined
  st().mutate((d) => {
    const q = had ? waitingPaper(d) : undefined
    if (q) for (const x of fresh) setProposed(d, q, x, true)
    id = paperId(q ?? addProposal(d, fresh, t))
  })
  if (!id) return
  if (!had) took('quote', t)
  st().select(null)
  seeQuote(id)
  if (had) st().toastUndo(`${plural(fresh.length, 'thing')} put on quote ${had.number}`)
}
