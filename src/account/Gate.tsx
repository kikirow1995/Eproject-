// The door to the app where there are accounts: nobody is past it until they have signed in, and
// what is on the device is kept apart for each person who has.

import { useEffect, useState } from 'react'
import { isAside, useStore } from '../model/store'
import { setSpaceOf } from '../platform/storage'
import { Hosts } from '../ui/Hosts'
import { Loading } from '../ui/Loading'
import { fetchTheRest, soon } from '../ui/lazy'
import { backFromPaying, begin, check, chosen, leave } from './api'
import './account.css'
import { CONTACT } from './config'
import { FromLink, Front, SignIn, Welcome } from './SignIn'
import { useAccount } from './state'
import { startSync } from './sync'

const App = soon(() => import('../App').then((m) => m.default), Loading)
const Paywall = soon(() => import('./Paywall').then((m) => m.default), Loading)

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
  // while they sign in, or choose a password, the rest is on its way
  useEffect(() => {
    if (phase !== 'loading') void fetchTheRest()
  }, [phase])
  // somebody made up for a demo has nowhere of their own on the device
  if (inside && space !== me.id && !isAside()) {
    // before the app reads anything: whose it is decides where it looks
    space = me.id
    setSpaceOf(me.id)
  }
  useEffect(() => {
    if (!inside || isAside()) return
    // once what is on the device has been read
    const go = () => useStore.getState().ready && !isAside() && (startSync(), true)
    if (go()) return
    return useStore.subscribe((s, was) => void (s.ready && !was.ready && go()))
  }, [inside])
  if (phase === 'loading') return <Loading />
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
