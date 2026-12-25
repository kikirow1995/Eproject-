// The way into the Certiphase part of the app: signing in, joining by a link, choosing a password, and what is
// said to somebody it is not for. What the pages look like is in src/certiphase/way-in.tsx; here they are joined
// to the account system. It is the same account as for the rest of the app, whichever door is used.

import type { ReactNode } from 'react'
import { Btn, JoinDoor, LinkDoor, Outside, SignInDoor, WordDoor } from '../certiphase/way-in'
import { db, followLink, here, leave, leaveLink, linkTrouble, sorry, type Whose } from './api'
import { setSide } from './side'
import { lookNow, useSkin } from './skin'
import { type Standing, useAccount } from './state'

/** Wait for it, and say what is wrong in words for the person if it does not work. */
async function done(work: PromiseLike<{ error: unknown } | void>): Promise<void> {
  try {
    const got = await work
    if (got?.error) throw got.error
  } catch (e) {
    throw new Error(sorry(e))
  }
}

function Way({ children }: { children: ReactNode }) {
  useSkin()
  return <Outside night={lookNow() === 'dark'}>{children}</Outside>
}

export function TeamSignIn() {
  const offline = useAccount((s) => s.offline)
  return (
    <Way>
      <SignInDoor
        word={offline ? 'You are signed out and offline. Connect to the internet to sign in. Any unsent work is saved on this device.' : linkTrouble}
        signIn={async (email, password) => {
          await done(db.auth.signInWithPassword({ email, password }))
          setSide('certiphase')
          // from the start, with what is this person's and nobody else's. Nothing more happens on this page
          location.reload()
          await new Promise(() => {})
        }}
        forgot={(email) => done(db.auth.resetPasswordForEmail(email, { redirectTo: here() }))}
        elsewhere={() => setSide('eproject')}
      />
    </Way>
  )
}

export const TeamLink = ({ who }: { who: Whose }) => (
  <Way>
    <LinkDoor who={who} go={() => done(followLink(true))} leave={leaveLink} />
  </Way>
)

export const TeamWelcome = ({ me, onDone }: { me: Standing; onDone: () => void }) => (
  <Way>
    <JoinDoor
      me={{ name: me.name, email: me.email, joining: !me.agreed }}
      save={async ({ name, password }) => {
        // the same one again is no trouble while they are joining: the first go may have got only this far
        const { error } = await db.auth.updateUser({ password })
        if (error && (me.agreed || !/different from the old/i.test(error.message))) throw new Error(sorry(error))
        if (!me.agreed) {
          await done(db.from('profiles').update({ name }).eq('id', me.id))
          await done(db.rpc('agree'))
        }
        onDone()
      }}
    />
  </Way>
)

export const TeamClosed = () => (
  <Way>
    <WordDoor title="Account closed" words="Your Certiphase account is no longer active. If you believe this is a mistake, please contact your manager.">
      <Btn big onClick={() => void leave()}>Sign out</Btn>
    </WordDoor>
  </Way>
)

/** Signed in, but to an account that has nothing to do with the company. */
export const NotOnTeam = ({ me }: { me: Standing }) => (
  <Way>
    <WordDoor title="Access restricted" words={`You are signed in as ${me.email}. This section is for Certiphase management and employees only. If you are an employee, sign in with the email address you were invited with.`}>
      <Btn as="lead" big onClick={() => setSide('eproject')}>Go to EProject</Btn>
      <Btn big onClick={() => void leave()}>Sign out</Btn>
    </WordDoor>
  </Way>
)
