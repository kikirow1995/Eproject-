// The AI for one person, as the creator has it: a switch for it in each of the two apps, one for each thing that it does for them, which Claude they can choose, and
// who pays. Each is done the moment that it is pressed, and is so for them a few seconds later, whatever they are in the middle of. It comes up over the page in
// EProject, and the same in Certiphase, in its own look (../ai/team/People.tsx).

import { useCallback, useEffect, useState } from 'react'
import type { Open } from '../../supabase/functions/_shared/models'
import { type Side, skillsOf } from '../../supabase/functions/_shared/skills'
import { pounds2 } from '../ai/text'
import { APPS, called } from '../certiphase/model/access'
import { useStore } from '../model/store'
import { confirmDialog, Modal, Num, Seg, Toggle } from '../ui/kit'
import './account.css'
import { type AiPerson, type AiRules, asEverybody, isIn, onTheHouse, plain, saidOfThem, say, switchTo, usually, type Whom } from './aiPeople'
import { db, sorry } from './api'
import { ModelGrid } from './ModelGrid'

/** Somebody, as the list of who has what has them. */
export interface Them extends Whom {
  name: string
  email: string
  eproject: boolean
  certiphase: boolean
}

/** How they are told of something, and asked before something: each of the two apps has its own way. */
export interface Ways {
  done(words: string): void
  /** It could not be done. */
  wrong(e: unknown): void
  /** `act` is done once they have said yes. */
  sure(x: { title: string; words: string; yes: string; act: () => void }): void
}
const HERE: Ways = {
  done: (words) => useStore.getState().toast(words),
  wrong: (e) => useStore.getState().toast(sorry(e), 8000),
  sure: async ({ title, words, yes, act }) => void ((await confirmDialog(title, words, yes, false)) && act()),
}

export function PersonAi({ p, rules, onChange, onClose }: { p: Them; rules: AiRules; /** Something has been said of them. */ onChange: () => unknown; onClose: () => void }) {
  return (
    <Modal
      title={`The AI for ${called(p)}`}
      onClose={onClose}
      wide
      footer={
        <button type="button" className="btn primary" onClick={onClose}>
          Done
        </button>
      }
    >
      <AiFor p={p} rules={rules} first="eproject" ways={HERE} onChange={onChange} />
    </Modal>
  )
}

/** All of it. `first`: the app that it has come up in, which is at the top. */
export function AiFor({ p, rules, first, ways, onChange }: { p: Them; rules: AiRules; first: Side; ways: Ways; onChange: () => unknown }) {
  const [x, setX] = useState<AiPerson>()
  const [wrong, setWrong] = useState(false)
  const [used, setUsed] = useState<{ cents: number; pence: number }>()
  useEffect(() => {
    void saidOfThem(p.id).then(setX, () => setWrong(true))
    void db.rpc('ai_money').then(({ data }) => {
      const month = (data as { month: { id: string; cents: number; pence: number }[] } | null)?.month
      if (month) setUsed(month.find((m) => m.id === p.id) ?? { cents: 0, pence: 0 })
    })
  }, [p.id])
  const put = useCallback(
    async (to: Partial<AiPerson>) => {
      const was = x!
      setX({ ...was, ...to })
      try {
        await say(p.id, to)
        void onChange()
      } catch (e) {
        setX(was)
        ways.wrong(e)
      }
    },
    [x, p.id, onChange, ways],
  )
  const name = called(p)
  const sides = (['eproject', 'certiphase'] as const).filter((side) => p[side] && isIn(side)).sort((a) => (a === first ? -1 : 1))
  const own = !!x && JSON.stringify(x) !== JSON.stringify({ ...x, ...plain(p.id) })
  const house = !!x && onTheHouse(p, x)
  const pounds = (cents: number) => Math.round(cents * rules.rate) / 100
  if (wrong) return <p>There is no connection just now, so this cannot be shown or changed.</p>
  if (!x) return <p className="muted">Loading…</p>
  return (
    <div className="col gap16" data-person={p.id}>
      <p className="small muted">Whatever you switch is so for them within a few seconds, even if they are in the middle of something.</p>
      {sides.map((side) => (
        <OneSide key={side} p={p} side={side} x={x} rules={rules} put={put} both={sides.length > 1} ways={ways} />
      ))}
      {(p.eproject || p.certiphase) && (
        <section className="col gap8">
          <h3 className="section-title" style={{ margin: 0 }}>
            Who pays
          </h3>
          {p.eproject && !p.ours && <Toggle label="You pay for what they use" checked={x.free} onChange={(free) => void put({ free })} />}
          <p className="small muted">{p.ours ? 'They work for you, so you pay for what they use.' : house ? 'Nothing is taken from them for it.' : p.certiphase ? `${p.eproject ? `They pay by card for what they use in EProject, with your ${rules.fee}% in the price. ` : ''}You pay for what they use in Certiphase.` : `They pay by card as they use it, with your ${rules.fee}% in the price.`}</p>
          {(house || p.certiphase) && (
            <div className="row wrap ai-limit">
              <Num
                label="The most they can use in a month"
                unit="£"
                min={0}
                dp={2}
                value={x.month_cents === null ? undefined : pounds(x.month_cents)}
                placeholder={pounds(rules.month_cents).toFixed(2)}
                onChange={(v) => void put({ month_cents: v === undefined ? null : Math.min(1000000, Math.round((v * 100) / rules.rate)) })}
                hint={x.month_cents === null ? 'As it is for everybody you pay for' : 'Empty it to go back to the same as everybody'}
              />
            </div>
          )}
          {used && (
            <p className="small">
              {used.cents > 0 ? `This month they have used ${pounds2(used.cents * rules.rate)}, at what Anthropic charge${Number(used.pence) > 0 ? `, and been charged ${pounds2(Number(used.pence))}` : ''}.` : 'They have not used it this month.'}
            </p>
          )}
        </section>
      )}
      {own && (
        <button
          type="button"
          className="btn ghost"
          style={{ alignSelf: 'flex-start' }}
          onClick={() =>
            ways.sure({
              title: 'Put it back?',
              words: `Everything here goes back to how it is for everybody like ${name}.`,
              yes: 'Put it back',
              act: () =>
                void asEverybody(p.id).then(() => {
                  ways.done('They have it as everybody like them does.')
                  setX(plain(p.id))
                  void onChange()
                }, ways.wrong),
            })
          }
        >
          Put it all back to how it is for everybody
        </button>
      )}
    </div>
  )
}

/** One of the two apps: whether they have it there, what it does for them, and which Claude. */
function OneSide({ p, side, x, rules, put, both, ways }: { p: Them; side: Side; x: AiPerson; rules: AiRules; put: (x: Partial<AiPerson>) => Promise<void>; both: boolean; ways: Ways }) {
  const on = x[side] ?? usually(p, side, rules)
  const skills = skillsOf(side, side === 'certiphase' ? 'trade' : p.kind === 'customer' ? 'customer' : 'trade').filter((s) => !s.ours || p.ours)
  const key = side === 'certiphase' ? 'cp_open' : 'open'
  const own = x[key]
  return (
    <section className="col gap12 ai-side">
      <Toggle label={<b>{both || side === 'certiphase' ? `The AI in ${APPS[side]}` : 'They can use the AI'}</b>} checked={on} onChange={(v) => void put(switchTo(p, side, v, rules))} />
      {on && (
        <>
          <div className="col gap8">
            <h3 className="section-title" style={{ margin: 0 }}>
              What it does for them
            </h3>
            {skills.map((s) => (
              <Toggle
                key={s.id}
                label={
                  <>
                    {s.name}
                    {s.says && <span className="small muted ai-says">{s.says}</span>}
                  </>
                }
                checked={!x.off.includes(s.id)}
                onChange={(v) => void put({ off: v ? x.off.filter((o) => o !== s.id) : [...x.off, s.id] })}
              />
            ))}
            <p className="small muted">It always answers questions, and looks things up for them.</p>
          </div>
          <div className="col gap8">
            <h3 className="section-title" style={{ margin: 0 }}>
              Which Claude, and how hard it can think
            </h3>
            <Seg
              value={own ? 'own' : 'all'}
              onChange={(v) => void (v === (own ? 'own' : 'all') || put({ [key]: v === 'own' ? rules[key] : null }))}
              options={[
                { value: 'all', label: 'The same as everybody' },
                { value: 'own', label: 'Their own' },
              ]}
            />
            {own && <ModelGrid open={own} side={side} onChange={(o: Open) => void put({ [key]: o })} tell={ways.done} />}
          </div>
        </>
      )}
    </section>
  )
}
