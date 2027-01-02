// Who has the AI here: one list, with a switch for each of the people who work here and one for all of them. Only the creator can
// switch any of it. What it does for somebody, which Claude it is and how much can be spent on it are a press further on.

import { AppWindow, SlidersHorizontal, UserPlus } from 'lucide-react'
import { useState } from 'react'
import type { Account } from '../data/backend'
import { accounts, theHost, useCp } from '../data/store'
import { called } from '../model/access'
import type { ID } from '../model/types'
import { Btn, Card, Empty, Face, Head, Note, Toggle, useAsked } from '../ui/kit'
import { go, oops, open, say } from '../ui/nav'
import { ForEverybody, WhatItDoes } from './Access'
import { AddPerson } from './Team'

export function StaffAi() {
  const { got, wrong, again } = useAsked(accounts, [])
  const people = theHost().ai?.people
  const team = useCp((s) => s.all.staff)
  /** What has just been switched, until the list has it as well. */
  const [now, setNow] = useState<Record<ID, boolean>>({})
  const [busy, setBusy] = useState(false)
  const list = (got ?? []).filter((a) => a.certiphase && !team[a.id]?.boss).sort((a, b) => called(a).localeCompare(called(b)))
  const old = !!got && !!list.length && list.every((a) => a.ai_certiphase === undefined)
  const has = (a: Account) => now[a.id] ?? !!a.ai_certiphase
  const on = list.filter(has).length
  const put = (to: Record<ID, boolean>) => setNow((x) => ({ ...x, ...to }))
  const one = async (a: Account, is: boolean) => {
    put({ [a.id]: is })
    try {
      await people!.give(a, 'certiphase', is)
      say(`The AI is ${is ? 'on' : 'off'} for ${called(a)}`)
    } catch (e) {
      put({ [a.id]: !is })
      oops(e)
    }
    again()
  }
  const all = async (is: boolean) => {
    const was = Object.fromEntries(list.map((a) => [a.id, has(a)]))
    setBusy(true)
    put(Object.fromEntries(list.map((a) => [a.id, is])))
    try {
      const back = await people!.giveAll(list.map((a) => ({ ...a, ai_certiphase: was[a.id] })), is)
      say(`The AI is ${is ? 'on' : 'off'} for all employees`, { name: 'Undo', act: () => (put(was), void back().catch(oops).then(again)) })
    } catch (e) {
      put(was)
      oops(e)
    }
    setBusy(false)
    again()
  }
  return (
    <div className="cp-page cp-narrow">
      <Head title="AI for employees" under="Choose who has the AI in Certiphase. It can only see and do what that employee can already see and do themselves. You pay for what they use, up to the limit that you set.">
        {people && !old && (
          <Btn onClick={() => open(<ForEverybody done={again} />)}>
            <SlidersHorizontal size={17} />
            Limits and settings
          </Btn>
        )}
      </Head>
      {wrong && <Note as="bad" more={<Btn small onClick={again}>Try again</Btn>}>{got ? 'This list could not be updated. It shows who had the AI when it was last received.' : wrong}</Note>}
      {old && <Note>Your account system needs one update before this can be changed here. In GitHub, open the EProject repository, go to Actions, choose “Set up accounts” and select “Run workflow”.</Note>}
      {!got && !wrong && <p className="cp-2">Loading…</p>}
      {got && !list.length && (
        <Card>
          <Empty icon={<UserPlus />} title="No employees yet" more={<Btn as="lead" onClick={() => open(<AddPerson />)}>Add employee</Btn>}>Each employee you add is listed here, with a switch for the AI.</Empty>
        </Card>
      )}
      {people && !old && list.length > 0 && (
        <Card className="none" title="All employees" more={<Toggle on={on === list.length} set={(is) => void (!busy && all(is))}><span className="cp-hide">The AI for all employees</span></Toggle>}>
          <p className="cp-hint cp-under">{on === list.length ? 'On for everybody' : on ? `On for ${on} of ${list.length}` : 'Off for everybody'}. Switching them all also sets what a new employee starts with.</p>
          <div className="cp-list">
            {list.map((a) => (
              <div key={a.id} className="cp-item cp-ai-row">
                <Face who={a.id} />
                <span className="cp-grow">
                  <span className="cp-b" style={{ display: 'block' }}>{called(a)}</span>
                  <span className="cp-2 cp-sm">{has(a) ? 'AI on' : 'AI off'}{a.joined ? '' : ', has not signed in yet'}</span>
                </span>
                {has(a) && <Btn small as="plain" onClick={() => open(<WhatItDoes a={a} done={again} />)}>What it does</Btn>}
                <Toggle on={has(a)} set={(is) => void one(a, is)}><span className="cp-hide">The AI for {called(a)}</span></Toggle>
              </div>
            ))}
          </div>
        </Card>
      )}
      <div className="cp-btns"><Btn small as="plain" onClick={() => go('access')}><AppWindow size={16} />Who can use EProject, and the AI in it</Btn></div>
    </div>
  )
}
