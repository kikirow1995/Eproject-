// Who can use which of the two: EProject, and Certiphase, which is for the people who work for the creator; and whether the AI is there for them. Each is given
// and taken away on its own, and only by the creator. The same list is under App access in Certiphase, in the same words.

import { ArrowRight, Building2, HardHat, SlidersHorizontal, UserRound } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { type App, APPS, askAbout, called, saidOf, type Somebody, whoIs } from '../certiphase/model/access'
import type { ID } from '../model/types'
import { useTry } from '../try/state'
import { Chips, Some } from '../ui/Arrange'
import { confirmDialog, Toggle } from '../ui/kit'
import { PopUp } from '../ui/ErrorBoundary'
import { sheet } from '../ui/lazy'
import { tryTo } from './Account'
import './account.css'
import { type AiRules, isIn, rulesNow, say, switchTo } from './aiPeople'
import { ask, db, whichAccount } from './api'
import type { Them } from './PersonAi'
import { toCertiphase } from './Sides'
import { useAccount } from './state'
import { everything } from './sync'

const PersonAi = sheet<{ p: Them; rules: AiRules; onChange: () => unknown; onClose: () => void }>(() => import('./PersonAi').then((m) => m.PersonAi), () => useAccount.getState().me?.role === 'creator')

interface Has extends Somebody {
  id: ID
  staff: boolean
  joined: boolean
  /** Whether the AI is switched on for them in each of the two, and whether anything else has been said of it by name. */
  ai_eproject?: boolean
  ai_certiphase?: boolean
  ai_own?: boolean
}
/** The account system is from before this could be asked of it. */
class Old extends Error {}

/** What there was the last time, to be shown while it is fetched again. It is of the one account: the people of a demo, or of the made-up one, are not to be seen in another. */
let last: { of: number; list: Has[] } | undefined

const WHICH: { id: string; label: string; under?: string; has: (p: Has) => boolean }[] = [
  { id: 'all', label: 'Everyone', has: () => true },
  { id: 'eproject', label: 'EProject only', under: 'These cannot open or see anything in Certiphase.', has: (p) => p.eproject && !p.certiphase },
  { id: 'both', label: 'Both', under: 'These can open EProject and Certiphase.', has: (p) => p.eproject && p.certiphase },
  { id: 'certiphase', label: 'Certiphase only', under: 'These cannot open or see anything in EProject.', has: (p) => p.certiphase && !p.eproject },
  { id: 'none', label: 'No access', under: 'These cannot sign in to either.', has: (p) => !p.certiphase && !p.eproject },
]

export function AccessList({ q, onChange }: { q: string; onChange: () => unknown }) {
  const [list, setList] = useState(() => (last?.of === whichAccount() ? last.list : undefined))
  const made = useAccount((s) => !!s.me?.madeUp)
  const trying = useTry((s) => !!s.on)
  /** Who of those made up is seen there. It is fetched only where somebody is trying the app out. */
  const [seen, setSeen] = useState<string>()
  useEffect(() => void (trying && import('../try/people').then((m) => setSeen(m.PEOPLE.filter((x) => x.team).map((x) => x.name).join(' and as ')))), [trying])
  const [wrong, setWrong] = useState<string>()
  const [which, setWhich] = useState('all')
  const [rules, setRules] = useState<AiRules>()
  /** Whose AI is being seen to. */
  const [ai, setAi] = useState<ID>()
  // from before there was a switch for each of them, there are only the two for the apps
  useEffect(() => void rulesNow().then(setRules, () => {}), [])
  const load = useCallback(async () => {
    try {
      const of = whichAccount()
      const got = await everything<Has>(async (a, b) => {
        const r = await db.rpc('access_list').range(a, b)
        if (r.error?.code === 'PGRST202') throw new Old()
        return r
      })
      last = { of, list: got }
      setList(got)
      setWrong(undefined)
    } catch (e) {
      setWrong(e instanceof Old ? 'Your account system needs one update before access can be changed here. On GitHub, open the EProject repository, go to Actions, choose “Set up accounts” and press “Run workflow”.' : 'There is no connection just now, so this cannot be brought up to date or changed.')
    }
  }, [])
  useEffect(() => void load(), [load])

  const change = async (p: Has, app: App, on: boolean) => {
    const { title, words, yes } = askAbout(p, app, on)
    if (!(await confirmDialog(title, words, yes, !on))) return
    await tryTo(() => ask('people', { do: 'access', id: p.id, [app]: on }), `${saidOf(p, app, on)}.`)
    await Promise.all([load(), onChange()])
  }
  const changeAi = async (p: Has, side: App, on: boolean) => {
    // it is seen to have gone over at once. Nothing is lost by it, and it can be put back as quickly, so nobody is asked
    setList((l) => l?.map((x) => (x.id === p.id ? { ...x, [`ai_${side}`]: on } : x)))
    await tryTo(() => say(p.id, switchTo(p, side, on, rules!)), `The AI is ${on ? 'on' : 'off'} for ${called(p)}${side === 'certiphase' ? ' in Certiphase' : ''}.`)
    await load()
  }
  const words = q.toLowerCase().split(/\s+/)
  const matching = (list ?? []).filter((p) => words.every((w) => `${p.name} ${p.email} ${p.company}`.toLowerCase().includes(w)))
  const now = WHICH.find((w) => w.id === which)!
  const found = matching.filter(now.has)
  const its = list?.find((p) => p.id === ai)
  return (
    <>
      <p className="small muted">Each person has a switch for each app{rules ? ', and one for the AI in it' : ''}. Turning one on never turns another on, and only you can change them. What you change is so for them within a few seconds.</p>
      {/* somebody made up who is given it here still has no such page: it would look as if the switch did nothing */}
      {trying && seen && <p className="small muted">While the app is being tried out, Certiphase is seen as {seen} only.</p>}
      {wrong && <div className="issue warn">{wrong}</div>}
      {!list && !wrong && <div className="muted">Loading…</div>}
      {!!list?.length && <Chips label="Which of them to show" value={which} onChange={setWhich} all={WHICH.map((w) => ({ id: w.id, label: w.label, n: matching.filter(w.has).length }))} />}
      {now.under && found.length > 0 && <p className="small muted">{now.under}</p>}
      {found.length > 0 && (
        <div className="pick-list" data-tour="access">
          <Some rows={found} first={30} every={`${q}:${which}`}>
            {(rows) =>
              rows.map((p) => (
                <div key={p.id} className="who-row can-use" data-person={p.id}>
                  {p.kind === 'customer' ? <UserRound size={18} color="var(--muted)" /> : p.ours ? <HardHat size={18} color="var(--muted)" /> : <Building2 size={18} color="var(--muted)" />}
                  <span className="grow">
                    <span className="bold two-lines">{called(p)}</span>
                    <span className="tiny muted two-lines">{[whoIs(p), p.name && p.email, !p.joined && 'not joined yet'].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="two-apps" role="group" aria-label={`What ${called(p)} can open`}>
                    {(['eproject', 'certiphase'] as const).map((app) => (
                      <span key={app} className="app-can" role="group" aria-label={APPS[app]}>
                        <Toggle label={APPS[app]} checked={p[app]} onChange={(on) => void change(p, app, on)} />
                        {rules && p[app] && isIn(app) && p[`ai_${app}`] !== undefined && <Toggle label="The AI" checked={!!p[`ai_${app}`]} onChange={(on) => void changeAi(p, app, on)} />}
                      </span>
                    ))}
                  </span>
                  {rules && (p.eproject || p.certiphase) && p.ai_own !== undefined && (
                    <button type="button" className={`btn sm ${p.ai_own ? 'on' : 'ghost'}`} onClick={() => setAi(p.id)} title={`What the AI does for ${called(p)}, which Claude, and who pays`}>
                      <SlidersHorizontal size={15} /> What the AI does
                    </button>
                  )}
                </div>
              ))
            }
          </Some>
        </div>
      )}
      {list && !found.length && <p className="small muted">{q.trim() ? `Nobody matches “${q.trim()}”.` : list.length ? 'Nobody here.' : 'Nobody has been added yet.'}</p>}
      {/* there is no way across for somebody made up: that part has a made-up company of its own */}
      {!made && (
        <div className="card row wrap between" style={{ gap: 10 }}>
          <p className="small muted" style={{ flex: '1 1 260px' }}>
            <b>Add someone</b> above gives EProject only. Employees are added in Certiphase, and get EProject only if you say so.
          </p>
          <button
            className="btn sm"
            onClick={async () => {
              const { arriveAt } = await import('../certiphase')
              arriveAt({ page: 'team' })
              toCertiphase()
            }}
          >
            Add an employee <ArrowRight size={15} />
          </button>
        </div>
      )}
      {its && rules && (
        <PopUp onGone={() => setAi(undefined)}>
          <PersonAi p={its} rules={rules} onChange={load} onClose={() => setAi(undefined)} />
        </PopUp>
      )}
    </>
  )
}
