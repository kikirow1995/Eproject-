// On a quote for work that is only shown on the drawing so far: what is in it, each to be looked at where it goes or taken
// out, and once they have said yes, a way to have it all on the drawing for real.

import { Box, Check, HandHelping } from 'lucide-react'
import { paperIn } from '../model/papers'
import { wishesOn } from '../model/placing'
import { recount, tradeOf } from '../model/quote'
import { couldBe, paperOf, setProposed, toPutOn } from '../model/quotefor'
import { useProject, useStore } from '../model/store'
import type { ID, Quote, Wish } from '../model/types'
import { gotOf, wishName, wishWhere, wishWords } from '../model/wishes'
import { showIt } from './showing'
import { WishIcon } from './Wishes'

export function Shown({ q }: { q: Quote }) {
  const p = useProject()
  const all = couldBe(p, q)
  const on = new Set(q.proposes)
  const waiting = toPutOn(p, q)
  // the same things in the same place are one line: four downlights in the kitchen
  const rows = new Map<string, { ids: ID[]; w: Wish; where: string; no?: string; there: boolean }>()
  for (const w of all) {
    const no = on.has(w.id) ? undefined : paperOf(p, w.id)?.number
    const where = [wishWhere(p, w), wishWords(w)].filter(Boolean).join(': ')
    const there = gotOf(p, w)
    const key = JSON.stringify([wishName(w), where, on.has(w.id), no, there])
    const had = rows.get(key)
    if (had) had.ids.push(w.id)
    else rows.set(key, { ids: [w.id], w, where, no, there })
  }
  const tick = (ids: ID[], v: boolean) => {
    const { mutate, project, ui, settings } = useStore.getState()
    mutate((d) => {
      const x = paperIn(d, ui.paperId)
      if (!x) return
      for (const id of ids) setProposed(d, x, id, v)
      recount(project!, x, tradeOf(settings).prices)
    })
  }
  return (
    <div className="col gap12" data-tour="shown-work">
      {all.length > 0 && (
        <div className="shown-list">
          {[...rows.values()].map(({ ids, w, where, no, there }) => {
            const name = `${ids.length > 1 ? `${ids.length} × ` : ''}${wishName(w)}`
            return (
              <div key={w.id} className={`shown-row ${on.has(w.id) ? '' : 'off'}`}>
                <label>
                  <input type="checkbox" checked={on.has(w.id)} onChange={(e) => tick(ids, e.target.checked)} />
                  <WishIcon kind={w.kind} />
                  <span>
                    <span className="bold two-lines">{name}</span>
                    {(where || no) && <span className="tiny muted two-lines">{[where, no && `on quote ${no}`].filter(Boolean).join(' · ')}</span>}
                  </span>
                </label>
                {there ? (
                  <span className="chip ok">On the drawing</span>
                ) : (
                  <button className="icon-btn sm" onClick={() => showIt(w.id)} title={`See ${name} in 3D`} aria-label={`See ${name} in 3D`}>
                    <Box size={16} />
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
      {!all.length && <p className="small muted" style={{ margin: 0 }}>Nothing is proposed yet. Put sockets, lights or anything else where they would go, and they are priced here with the cable and the time they take.</p>}
      <div className="row wrap gap8">
        {waiting.length > 0 && q.accepted && (
          <button className="btn primary" onClick={() => wishesOn(waiting.map((w) => w.id))} data-tour="shown-on">
            <Check size={16} /> Put it on the drawing
          </button>
        )}
        <button className={`btn ${all.length ? '' : 'primary'}`} onClick={() => showIt()} data-tour="shown-more">
          <HandHelping size={16} /> {all.length ? 'Propose more' : 'Propose it in 3D'}
        </button>
      </div>
    </div>
  )
}
