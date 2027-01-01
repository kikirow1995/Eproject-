// The AI on the front page: what has been spent on it this week, and how near that is to the most that there can be. A press goes to the rest of it on the
// Account page. Somebody who has never used it has nothing here, and nor has anybody who has put the AI away.

import { ChevronRight, Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import { shut } from '../../supabase/functions/_shared/chatSay'
import { cardName } from '../account/card'
import { whichAccount } from '../account/api'
import './spend.css'
import { EACH, lookAtSpend, openMySpend, type Spend, useSpend, worthShowing } from './spend'
import { Meter, ThisWeek } from './SpendChart'
import { useAi, useAsk } from './state'
import { pounds2 } from './text'

/** A line under it: what comes next, or why it has stopped. */
function next(it: Exclude<Spend, { kind: 'ours' }>): string {
  if (it.kind === 'creator') {
    const week = it.weeks.at(-1)
    return week && week.others > 0 ? `At what Anthropic charge. Others used ${pounds2(week.others)} and were charged ${pounds2(week.charged)}.` : 'At what Anthropic charge, for you and those you pay for. There is no limit on it.'
  }
  if (it.why === 'week' || it.why === 'card' || (it.why === 'credit' && it.used > 0)) return shut(it)
  if (!it.owner) return 'Your company pays for it.'
  if (it.left > 0) return `${pounds2(it.left)} of what was put in for it is left.`
  return it.card_on && it.card ? `${pounds2(EACH)} is taken from your ${cardName(it.card)} each time ${pounds2(EACH)} has been used. ${pounds2(-it.left)} so far.` : ''
}

export default function SpentCard() {
  const there = useAsk()
  const on = useAi((s) => s.can?.on)
  const { of, it: got } = useSpend()
  // after each answer, and whenever anything else about how they stand has changed
  const week = useAi((s) => s.can?.week)
  const left = useAi((s) => s.can?.pence)
  const last = useAi((s) => s.spent?.all)
  useEffect(() => void (there && on && lookAtSpend()), [there, on, week, left, last])
  const it = of === whichAccount() ? got : undefined
  if (!there || !on || !worthShowing(it)) return null
  const used = it.kind === 'pays' ? it.used : (it.weeks.at(-1)?.p ?? 0)
  const says = next(it)
  const stopped = it.kind === 'pays' && (it.why === 'week' || it.why === 'card')
  return (
    <section className="card ai-spent" data-tour="ai-spent" aria-label="What has been spent on the AI this week">
      <button type="button" className="ai-spent-open" onClick={openMySpend} title="See all of it on your Account page">
        <span className="ai-spent-head">
          <Sparkles size={16} color="var(--accent-text)" />
          <span className="grow">The AI this week</span>
          <b>{pounds2(used)}</b>
          {it.kind === 'pays' && <span className="small muted">of {pounds2(it.limit)}</span>}
          <ChevronRight size={16} color="var(--muted)" />
        </span>
        {it.kind === 'pays' && <Meter used={it.used} most={it.limit} label="Used this week" />}
        {says && <span className={stopped ? 'small ai-stopped' : 'small muted'}>{says}</span>}
      </button>
      <ThisWeek it={it} />
    </section>
  )
}
