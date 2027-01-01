// The door to the app where there are accounts: nobody is past it until they have signed in, and
// what is on the device is kept apart for each person who has.

import { Fragment, lazy, type ReactNode, Suspense, useEffect, useState } from 'react'
import { isAside, useStore } from '../model/store'
import { setSpaceOf } from '../platform/storage'
import { useTry } from '../try/state'
import { ErrorBoundary } from '../ui/ErrorBoundary'
import { Hosts } from '../ui/Hosts'
import { Loading } from '../ui/Loading'
import { fetchTheRest, soon, twice } from '../ui/lazy'
import { begin, check, chosen, lastRole, leave } from './api'
import './account.css'
import { CONTACT } from './config'
import { FromLink, Front, SignIn, Welcome } from './SignIn'
import { askedByName, setSide, useSide } from './side'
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
const TeamTry = lazy(() => twice(() => import('../try/team')))
/** Along the top while the creator tries the app out as somebody made up. Nobody else has a use for it, so nobody else fetches it. */
const TryBar = soon(
  () => import('../try/Bar').then((m) => m.default),
  Loading,
  () => useAccount.getState().me?.role === 'creator',
)
/** One of the pages that are Certiphase's own. */
const theirs = (page: ReactNode) => (
  <ErrorBoundary>
    <Suspense fallback={<Waiting />}>{page}</Suspense>
  </ErrorBoundary>
)

let space: string | undefined

export default function Gate() {
  const on = useTry((s) => s.on)
  const busy = useTry((s) => !!s.busy)
  const page = usePage()
  return (
    <>
      {(on || busy) && <TryBar />}
      {/* Nothing half typed or half pressed by one of them is left for the next: each has the page afresh, and there is none
          while they are being got ready, so that whatever a page puts away as it closes goes where it belongs. One that breaks
          is what they are looking for, and does not take the strip with it: that has the ways out, and is where it is written down */}
      {!busy && <Fragment key={on ?? ''}>{on ? <ErrorBoundary>{page}</ErrorBoundary> : page}</Fragment>}
    </>
  )
}

/** The page for whoever this is, and what has to be set going for them. */
function usePage(): ReactNode {
  const on = useTry((s) => s.on)
  const phase = useAccount((s) => s.phase)
  const me = useAccount((s) => s.me)
  const { side, door } = useSide()
  const [word, setWord] = useState<string>()
  useEffect(() => {
    void (async () => {
      const back = new URLSearchParams(location.search)
      await begin()
      if (!['paid', 'card', 'ai', 'credit', 'request', 'back'].some((x) => back.has(x))) return
      const said = await twice(() => import('./paying')).then((m) => m.backFromPaying())
      if (!said) return
      setWord(said)
      if (back.has('request')) useStore.getState().setUi({ screen: 'requests' })
      // what was paid for, or paid with, is on that page
      if (['card', 'ai', 'credit'].some((x) => back.has(x))) useStore.getState().setUi({ screen: 'account' })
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
  // somebody made up for a demo has nowhere of their own on the device. Whoever only works for the creator has a little there as well: what they have learned
  if ((inside || (phase === 'in' && onTeam(me))) && me && !me.madeUp && space !== me.id && !isAside()) {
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
  // what the creator gives them, or takes away, is so in a few seconds
  const real = phase === 'in' && !!me && !me.madeUp && me.role !== 'creator'
  useEffect(() => {
    if (!real || isAside()) return
    let stop: (() => void) | undefined
    let over = false
    const from = useAccount.getState().me
    void twice(() => import('./watch')).then((m) => void (over || (stop = m.watchStanding(from)))).catch(() => {})
    return () => {
      over = true
      stop?.()
    }
  }, [real])
  // whoever used this device last had Certiphase, or they had it themselves until just now. They have only the one, and that is where they are taken
  const stray = phase === 'in' && side === 'certiphase' && !!me && me.role !== 'employee' && !onTeam(me) && !me.madeUp
  useEffect(() => {
    if (stray && !askedByName()) setSide('eproject')
  }, [stray])
  // these two are seen in a made-up company, and are never anywhere near the real one
  if (on === 'employee' || on === 'certiphase') return <OneSide>{theirs(<TeamTry who={on} />)}</OneSide>
  const was = phase === 'loading' ? lastRole() : undefined
  if (phase === 'loading' && (side === 'certiphase' || was === 'employee' || (!was && door === 'certiphase'))) return <Waiting />
  if (phase === 'loading') return <Loading />
  if (phase === 'link') return <FromLink />
  if (phase === 'out') return door === 'certiphase' ? theirs(<TeamSignIn />) : <SignIn />
  if (phase === 'new') {
    const onDone = () => {
      if (!me?.madeUp) chosen()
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
  // it was asked for by its own address, so they know of it, and are told how whoever works there gets in
  if (stray && askedByName()) return theirs(<NotOnTeam me={me} />)
  if (!inside)
    return (
      <>
        <Paywall me={me} word={word} />
        <Hosts />
      </>
    )
  return <App />
}
