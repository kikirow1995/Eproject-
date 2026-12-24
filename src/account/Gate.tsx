// The door to the app where there are accounts: nobody is past it until they have signed in, and
// what is on the device is kept apart for each person who has.

import { Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import App from '../App'
import { useStore } from '../model/store'
import { setSpaceOf } from '../platform/storage'
import { Hosts } from '../ui/Hosts'
import { backFromPaying, begin, check, chosen, leave } from './api'
import './account.css'
import { CONTACT } from './config'
import { FromLink, Front, SignIn, Welcome } from './SignIn'
import { useAccount } from './state'
import { startSync } from './sync'
import { Paywall } from './Paywall'

let space: string | undefined

export default function Gate() {
  const phase = useAccount((s) => s.phase)
  const me = useAccount((s) => s.me)
  const [word, setWord] = useState<string>()
  useEffect(() => {
    void (async () => {
      const asked = new URLSearchParams(location.search).has('request')
      await begin()
      const said = await backFromPaying()
      if (!said) return
      setWord(said)
      if (asked) useStore.getState().setUi({ screen: 'requests' })
      setTimeout(() => useStore.getState().toast(said, 7000), 900)
      setTimeout(() => setWord(undefined), 12000)
    })()
  }, [])
  const inside = phase === 'in' && !!me && (me.role !== 'customer' || me.may)
  if (inside && space !== me.id) {
    // before the app reads anything: whose it is decides where it looks
    space = me.id
    setSpaceOf(me.id)
  }
  useEffect(() => {
    if (!inside) return
    // once what is on the device has been read
    const go = () => useStore.getState().ready && (startSync(), true)
    if (go()) return
    return useStore.subscribe((s, was) => void (s.ready && !was.ready && go()))
  }, [inside])
  if (phase === 'loading')
    return (
      <div className="row center" style={{ height: '100%', flexDirection: 'column', gap: 14 }}>
        <div className="brand-mark">
          <Zap size={26} />
        </div>
        <div className="muted">Loading…</div>
      </div>
    )
  if (phase === 'link') return <FromLink />
  if (phase === 'out') return <SignIn />
  if (phase === 'new')
    return (
      <Welcome
        onDone={() => {
          chosen()
          useAccount.setState((s) => ({ phase: 'in', me: s.me && { ...s.me, agreed: true } }))
          void check()
        }}
      />
    )
  if (phase === 'closed' || !me)
    return (
      <Front>
        <h2>This account has been closed</h2>
        <p>You are not being charged. If you think this is a mistake, get in touch with {CONTACT || 'whoever set the app up for you'}.</p>
        <button className="btn" onClick={() => void leave()}>
          Sign out
        </button>
      </Front>
    )
  if (!inside)
    return (
      <>
        <Paywall me={me} word={word} />
        <Hosts />
      </>
    )
  return <App />
}
