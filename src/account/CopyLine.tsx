// Where something on a job has just been finished: the customer has a copy of it in their account from before that, and one
// press brings it up to date. If nobody has one, there is a way to send it to them.

import { CloudUpload, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from '../model/store'
import type { Project } from '../model/types'
import { tryTo } from './Account'
import './account.css'
import { tidy } from './contacts'
import { behind, copiesOf, type CopyLine as Copy, customers, give } from './share'
import { useAccount } from './state'
import { offerWords } from './words'

/** `now`: what is new for them, as a sentence. `certs`: it is a certificate, which not every copy is made to hold. `onGo`: what this is on is to be put away, as another page is on its way. */
export default function CopyLine({ p, now, certs, onGo }: { p: Project; now: string; certs?: boolean; onGo: () => void }) {
  const me = useAccount((s) => s.me)
  const offline = useAccount((s) => s.offline)
  const [got, setGot] = useState<{ copy: Copy; name: string; joined: boolean }[]>()
  const [busy, setBusy] = useState('')
  const may = !!me?.may && !offline && !p.shared
  useEffect(() => {
    if (!may) return
    let live = true
    void (async () => {
      const copies = await copiesOf(p.id)
      const who = await customers(copies.map((c) => c.customer_email))
      if (live)
        setGot(
          copies.map((copy) => {
            const x = who.find((y) => y.email === copy.customer_email)
            return { copy, joined: !!x?.joined, name: x?.name || (tidy(p.client.email) === copy.customer_email && p.client.name.trim()) || copy.customer_email }
          }),
        )
    })().catch(() => undefined)
    return () => {
      live = false
    }
    // the job changes as it is looked at, and who has it does not
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, may])
  if (!may || !got) return null
  const share = () => {
    onGo()
    useStore.getState().setUi({ tab: 'more', moreView: 'share' })
  }
  if (!got.length)
    return p.client.name.trim() || p.client.email.trim() ? (
      <div className="card tight row wrap" style={{ gap: 8 }}>
        <span className="small grow">{p.client.name.trim() || 'The customer'} can have this in an account of their own, with the build to look round.</span>
        <button className="btn" onClick={share}>
          <Send size={16} /> Send them the build
        </button>
      </div>
    ) : null
  const old = got.filter((x) => behind(x.copy, p) && !(certs && x.copy.o?.certs === 'none'))
  return (
    <>
      {old.map(({ copy, name, joined }) => (
        <div key={copy.id} className="card tight row wrap" style={{ gap: 8 }}>
          <span className="small grow">
            <b>{name}</b> has a copy of this build from before this.
          </span>
          <button
            className="btn"
            disabled={!!busy}
            onClick={async () => {
              setBusy(copy.id)
              const ok = await tryTo(async () => {
                await give([p.id], copy.customer_email)
                if (joined) offerWords(`${name} has it now.`, { name, role: 'customer' }, now)
                else useStore.getState().toast(`It is there for ${name}, for when they join.`)
              })
              setBusy('')
              if (ok) setGot(got.filter((x) => x.copy.id !== copy.id))
            }}
          >
            <CloudUpload size={16} /> {busy === copy.id ? 'One moment…' : 'Bring it up to date'}
          </button>
        </div>
      ))}
    </>
  )
}
