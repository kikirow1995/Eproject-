// What the AI has cost, on the creator's dashboard in Certiphase: this week at a glance, and all of it a press away. It is what they
// and everybody they pay for have used in both of the apps, as on EProject's front page (../SpentCard.tsx).

import { ChevronRight } from 'lucide-react'
import { useEffect } from 'react'
import { whichAccount } from '../../account/api'
import { Btn, Card, Sheet } from '../../certiphase/ui/kit'
import { open } from '../../certiphase/ui/nav'
import { atCost, lookAtSpend, type Spend, useSpend } from '../spend'
import { SpendChart, ThisWeek } from '../SpendChart'
import { pounds2 } from '../text'
import { useTeamAi } from './state'
import './team.css'

type Cost = Extract<Spend, { kind: 'creator' }>
function useCost(): Cost | undefined {
  const { of, it } = useSpend()
  return of === whichAccount() && it?.kind === 'creator' ? it : undefined
}

function AllOfIt() {
  const it = useCost()
  return (
    <Sheet title="What the AI has cost" wide>
      {it && (
        <div className="cp-guest ai-team">
          <div className="col gap16">
            <SpendChart it={it} />
            {it.who.length > 1 && (
              <section className="col gap4">
                <h3 className="section-title" style={{ margin: 0 }}>
                  Who used it this week
                </h3>
                {it.who.map((x) => (
                  <div key={x.name} className="row small between" style={{ gap: 12 }}>
                    <span className="two-lines">{x.name}</span>
                    <span className="muted">{pounds2(x.p)}</span>
                  </div>
                ))}
              </section>
            )}
            <p className="small muted">{atCost(it)} It is what has been used in Certiphase and in EProject together.</p>
          </div>
        </div>
      )}
    </Sheet>
  )
}

export default function Spent() {
  const it = useCost()
  // after each answer here, and each time that they come to the page
  const last = useTeamAi((s) => s.spent?.all)
  useEffect(() => void lookAtSpend(), [last])
  // where none of it has been used for twelve weeks there is nothing to see
  if (!it?.weeks.some((w) => w.p > 0 || w.others > 0)) return null
  return (
    <Card
      title="The AI this week"
      more={
        <Btn small as="plain" onClick={() => open(<AllOfIt />)}>
          Details
          <ChevronRight size={15} />
        </Btn>
      }
    >
      <p className="cp-row">
        <b className="ai-team-cost">{pounds2(it.weeks.at(-1)?.p ?? 0)}</b>
        <span className="cp-2 cp-sm">at what Anthropic charge</span>
      </p>
      <div className="cp-guest ai-team">
        <ThisWeek it={it} />
      </div>
    </Card>
  )
}
