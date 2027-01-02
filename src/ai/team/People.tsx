// Who can have the AI in Certiphase, what it does for them and which Claude it is, as whoever runs the company says it from in there.
// It is the same as under People in EProject (../../account/PersonAi.tsx), kept in the same place, and drawn in the section's own
// colours. What goes around it, and when it is there, is the section's own (../../certiphase/pages/Access.tsx).

import { useEffect, useState } from 'react'
import { type AiRules, rulesNow, say as sayOf, sayForAll, switchTo } from '../../account/aiPeople'
import { db } from '../../account/api'
import { ModelGrid } from '../../account/ModelGrid'
import { AiFor, type Ways } from '../../account/PersonAi'
import type { Account } from '../../certiphase/data/backend'
import type { App } from '../../certiphase/model/access'
import { sure } from '../../certiphase/ui/kit'
import { oops, say } from '../../certiphase/ui/nav'
import { Num, Toggle } from '../../ui/kit'
import { pounds2 } from '../text'
import './team.css'

const WAYS: Ways = { done: say, wrong: oops, sure: ({ title, words, yes, act }) => sure({ title, children: words, yes, act }) }

export const give = async (a: Account, app: App, on: boolean): Promise<void> => sayOf(a.id, switchTo(a, app, on, await rulesNow()))

/** All of them at once. It is said of everybody, so that it goes for whoever comes later too, and nothing is left said of anybody by name. */
export async function giveAll(list: readonly Account[], on: boolean): Promise<() => Promise<void>> {
  const was = (await rulesNow()).staff
  // whoever has it other than as everybody has, has been switched by name
  const named = list.filter((a) => a.ai_certiphase !== was)
  await sayForAll({ staff: on })
  await Promise.all(named.map((a) => sayOf(a.id, { certiphase: null })))
  return async () => {
    await sayForAll({ staff: was })
    await Promise.all(named.map((a) => sayOf(a.id, { certiphase: !!a.ai_certiphase })))
  }
}

/** How it is for everybody, as it is being changed. */
function useRules(): { rules?: AiRules; wrong: boolean; put: (x: Partial<AiRules>) => Promise<void> } {
  const [rules, setRules] = useState<AiRules>()
  const [wrong, setWrong] = useState(false)
  useEffect(() => void rulesNow().then(setRules, () => setWrong(true)), [])
  return {
    rules,
    wrong,
    put: async (x) => {
      const was = rules!
      setRules({ ...was, ...x })
      try {
        await sayForAll(x)
      } catch (e) {
        setRules(was)
        oops(e)
      }
    },
  }
}
const Wait = ({ wrong }: { wrong: boolean }) => <p className="cp-2">{wrong ? 'There is no connection just now, so this cannot be shown or changed.' : 'Loading…'}</p>

export function For({ a, changed }: { a: Account; changed: () => void }) {
  const { rules, wrong } = useRules()
  return (
    <div className="cp-guest ai-team">
      {rules ? <AiFor p={a} rules={rules} first="certiphase" ways={WAYS} onChange={changed} /> : <Wait wrong={wrong} />}
    </div>
  )
}

interface Used {
  id: string
  name: string
  certiphase?: number
}
export function All({ changed }: { changed: () => void }) {
  const { rules, wrong, put } = useRules()
  const [used, setUsed] = useState<Used[]>()
  useEffect(() => {
    void db.rpc('ai_money').then(({ data }) => setUsed((data as { month: Used[] } | null)?.month.filter((x) => Number(x.certiphase) > 0)))
  }, [])
  if (!rules) return <Wait wrong={wrong} />
  const inPounds = (cents: number) => Math.round(cents * rules.rate) / 100
  return (
    <div className="cp-guest ai-team">
      <div className="col gap16">
        <p className="small muted">This is how it is in Certiphase for everybody that you have said nothing else of. Whatever you change is so for them within a few seconds.</p>
        <Toggle label={<b>Everybody who works here can use it</b>} checked={rules.staff} onChange={(staff) => void put({ staff }).then(changed)} />
        <p className="small muted">You pay for what they use. Each of them can have it switched on or off by name, and what it does for them chosen one thing at a time.</p>
        <section className="col gap8">
          <h3 className="section-title" style={{ margin: 0 }}>
            Which Claude, and how hard it can think
          </h3>
          <ModelGrid open={rules.cp_open} side="certiphase" onChange={(cp_open) => void put({ cp_open })} tell={say} />
          <p className="small muted">You can always choose any of them yourself.</p>
        </section>
        <section className="col gap8">
          <h3 className="section-title" style={{ margin: 0 }}>
            What it costs
          </h3>
          <div className="row wrap ai-limit">
            <Num label="The most each person you pay for can use in a month" unit="£" min={0} dp={2} value={inPounds(rules.month_cents)} required onChange={(v) => void put({ month_cents: Math.min(1000000, Math.round(((v ?? 0) * 100) / rules.rate)) })} hint="In both apps together, at what Anthropic charge" />
          </div>
          {used && !used.length && <p className="small">Nobody has used it in Certiphase this month.</p>}
          {!!used?.length && (
            <>
              <p className="small">
                {pounds2(used.reduce((n, x) => n + Number(x.certiphase), 0) * rules.rate)} has been used in Certiphase this month{used.length > 1 ? ':' : `, by ${used[0].name}.`}
              </p>
              {used.length > 1 &&
                used.map((x) => (
                  <div key={x.id} className="row small between" style={{ gap: 12 }}>
                    <span className="two-lines">{x.name}</span>
                    <span className="muted">{pounds2(Number(x.certiphase) * rules.rate)}</span>
                  </div>
                ))}
            </>
          )}
          <p className="small muted">What you have spent is on your Dashboard. What each person has used in both apps is in EProject, under People, then Prices.</p>
        </section>
      </div>
    </div>
  )
}
