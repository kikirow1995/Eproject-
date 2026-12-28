// The door to the app where there are accounts: nobody is past it until they have signed in, and
// what is on the device is kept apart for each person who has.

import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react'
import { isAside, useStore } from '../model/store'
import { setSpaceOf } from '../platform/storage'
import { ErrorBoundary } from '../ui/ErrorBoundary'
import { Hosts } from '../ui/Hosts'
import { Loading } from '../ui/Loading'
import { fetchTheRest, soon, twice } from '../ui/lazy'
import { backFromPaying, begin, check, chosen, lastRole, leave } from './api'
import './account.css'
import { CONTACT } from './config'
import { FromLink, Front, SignIn, Welcome } from './SignIn'
import { useSide } from './side'
import { OneSide } from './Sides'
import { inEProject, onTeam, useAccount } from './state'
import { startSync } from './sync'
import { Waiting } from './TeamBits'

const App = soon(() => import('../App').then((m) => m.default), Loading)
const Paywall = soon(() => import('./Paywall').then((m) => m.default), Loading)

const doors = () => twice(() => import('./CertiphaseDoor'))
const TeamSignIn = lazy(() => doors().then((m) => ({ default: m.TeamSignIn })))
const TeamWelcome = lazy(() => doors().then((m) => ({ default: m.TeamWelcome })))
const TeamClosed = lazy(() => doors().then((m) => ({ default: m.TeamClosed })))
const NotOnTeam = lazy(() => doors().then((m) => ({ default: m.NotOnTeam })))
const CertiphaseScreen = lazy(() => twice(() => import('./Certiphase')))
/** One of the pages that are Certiphase's own. */
const theirs = (page: ReactNode) => (
  <ErrorBoundary>
    <Suspense fallback={<Waiting />}>{page}</Suspense>
  </ErrorBoundary>
)

let space: string | undefined

export default function Gate() {
  const phase = useAccount((s) => s.phase)
  const me = useAccount((s) => s.me)
  const { side, door } = useSide()
  const [word, setWord] = useState<string>()
  useEffect(() => {
    void (async () => {
      const back = new URLSearchParams(location.search)
      await begin()
      const said = await backFromPaying()
      if (!said) return
      setWord(said)
      if (back.has('request')) useStore.getState().setUi({ screen: 'requests' })
      if (back.has('credit')) useStore.getState().setUi({ screen: 'account' })
      setTimeout(() => useStore.getState().toast(said, 7000), 900)
      setTimeout(() => setWord(undefined), 12000)
    })()
  }, [])
  // somebody who works for the creator has the Certiphase part, and nothing of the rest
  const inside = phase === 'in' && inEProject(me)
  // while they sign in, or choose a password, the rest is on its way. An employee has no use for it
  const wanted = phase !== 'loading' && me?.role !== 'employee' && (!!me || door !== 'certiphase')
  useEffect(() => {
    if (wanted) void fetchTheRest()
  }, [wanted])
  // somebody made up for a demo has nowhere of their own on the device
  if (inside && me && space !== me.id && !isAside()) {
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
  const was = phase === 'loading' ? lastRole() : undefined
  if (phase === 'loading' && (side === 'certiphase' || was === 'employee' || (!was && door === 'certiphase'))) return <Waiting />
  if (phase === 'loading') return <Loading />
  if (phase === 'link') return <FromLink />
  if (phase === 'out') return door === 'certiphase' ? theirs(<TeamSignIn />) : <SignIn />
  if (phase === 'new') {
    const onDone = () => {
      chosen()
      useAccount.setState((s) => ({ phase: 'in', me: s.me && { ...s.me, agreed: true } }))
      void check()
    }
    if (!me && side === 'certiphase') return <Waiting />
    // an engineer who is joining has the terms of the app to agree to, whichever way they came
    return me && (me.role === 'employee' || (side === 'certiphase' && me.agreed)) ? theirs(<TeamWelcome me={me} onDone={onDone} />) : <Welcome onDone={onDone} />
  }
  if ((phase === 'closed' || !me) && door === 'certiphase') return theirs(<TeamClosed />)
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
  // or an account in EProject with nothing in it for them until it is paid for
  if (me.role === 'employee' || (!inside && side === 'certiphase' && onTeam(me)))
    return (
      <OneSide>
        {theirs(<CertiphaseScreen />)}
      </OneSide>
    )
  if (side === 'certiphase' && !onTeam(me) && !me.madeUp) return theirs(<NotOnTeam me={me} />)
  if (!inside)
    return (
      <>
        <Paywall me={me} word={word} />
        <Hosts />
      </>
    )
  return <App />
}
