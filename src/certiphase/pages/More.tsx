// Everything there is no room for along the bottom of a phone.

import { ArrowLeft, LogOut, Moon, Sun } from 'lucide-react'
import { theHost, useCp, useMe, useRow } from '../data/store'
import { useCounts } from '../ui/counts'
import { Btn, Card, Face, firstName, Item } from '../ui/kit'
import { go, type Page } from '../ui/nav'
import { OnPhone } from '../ui/OnPhone'
import { Offline, phoneWays, signOut, toEProject, useNight, waysFor } from '../ui/ways'

export function More() {
  const me = useMe()
  const counts = useCounts()
  const host = theHost()
  const [night, flip] = useNight()
  const s = useRow('staff', me.id)
  const online = useCp((x) => x.online)
  const waiting = useCp((x) => x.queue.length)
  const phone = new Set<Page | undefined>(phoneWays(me.boss).map((w) => w?.page))
  const groups = waysFor(me.boss).map((g) => ({ ...g, ways: g.ways.filter((w) => !phone.has(w.page)) })).filter((g) => g.ways.length)
  return (
    <div className="cp-page">
      <Card className="none">
        <Item press={() => go(me.boss ? 'person' : 'me', me.boss ? { id: me.id } : {})}>
          <Face who={me.id} size="l" />
          <span className="cp-grow">
            <span className="cp-h" style={{ display: 'block' }}>{me.name || firstName(s)}</span>
            <span className="cp-2 cp-sm">{s?.title || (me.boss ? 'Creator' : 'Employee')}</span>
          </span>
        </Item>
      </Card>
      {groups.map((g) => (
        <section key={g.name}>
          <h2 className="cp-label" style={{ padding: '0 2px 7px' }}>{g.name}</h2>
          <Card className="none">
            <div className="cp-list cp-menu">
              {g.ways.map((w) => (
                <Item key={w.page} press={() => go(w.page)}>
                  <w.icon size={17} strokeWidth={1.8} />
                  <span className="cp-grow cp-b">{w.name}</span>
                  {w.count && counts[w.count] > 0 && <span className="cp-count">{counts[w.count]}</span>}
                </Item>
              ))}
            </div>
          </Card>
        </section>
      ))}
      {!online && <Offline n={waiting} />}
      {me.boss && <OnPhone />}
      <div className="cp-btns">
        <Btn onClick={flip}>
          {night ? <Sun size={16} /> : <Moon size={16} />}
          {night ? 'Light mode' : 'Dark mode'}
        </Btn>
        {host.eproject && !host.eproject.bar && (
          <Btn onClick={toEProject}>
            <ArrowLeft size={16} />
            Back to EProject
          </Btn>
        )}
        {!host.eproject && (
          <Btn onClick={signOut}>
            <LogOut size={16} />
            Sign out
          </Btn>
        )}
      </div>
    </div>
  )
}
