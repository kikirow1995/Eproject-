// Putting it on a phone, tablet or computer as an app of its own, with the Certiphase logo. Browsers go about it
// in different ways, so it says what to press where it cannot simply be done.

import { Download, EllipsisVertical, Share, SquarePlus, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { remember } from '../data/kv'
import { theHost } from '../data/store'
import icon from './icon.png'
import { Btn, Card } from './kit'
import { oops, say } from './nav'

/** What there is to do about it here. Nothing: it is there already, or there is no such thing. */
export function useOnPhone() {
  const [, look] = useState(0)
  const how = theHost().install?.now()
  const go = () => void theHost().install!.go().then((done) => (done && say('Installed. You can now open it from your home screen.'), look((n) => n + 1)), oops)
  return { how: how === 'installed' || how === 'embedded' ? undefined : how, go }
}
const Line = ({ n, children }: { n: number; children: ReactNode }) => (
  <li>
    <i>{n}</i>
    <span>{children}</span>
  </li>
)
const Ways = ({ how }: { how: 'ios' | 'manual' }) => (
  <ol className="cp-ways">
    {how === 'ios' ? (
      <>
        <Line n={1}>In Safari, tap <b>Share</b> <Share size={17} />. If it is not shown, tap the three dots first</Line>
        <Line n={2}>Select <b>Add to Home Screen</b> <SquarePlus size={17} /></Line>
        <Line n={3}>Open the app from your home screen and sign in</Line>
      </>
    ) : (
      <>
        <Line n={1}>Open the browser menu <EllipsisVertical size={17} /></Line>
        <Line n={2}>Choose <b>Install app</b>, or <b>Add to Home screen</b></Line>
      </>
    )}
  </ol>
)

/** As a card among others. */
export function OnPhone() {
  const { how, go } = useOnPhone()
  if (!how) return null
  return (
    <Card className="cp-onphone">
      <img src={icon} alt="" />
      <div className="cp-grow">
        <h2 className="cp-h sm">Install the app</h2>
        <p className="cp-2 cp-sm">Add it to your home screen for quick access, including when offline.</p>
        {how === 'prompt' ? <Btn as="lead" onClick={go}><Download size={18} />Install</Btn> : <Ways how={how} />}
      </div>
    </Card>
  )
}

const SEEN = 'cp-onphone'
/** On the front page, until it has been done or waved away. */
export function OnPhoneOnce() {
  const { how, go } = useOnPhone()
  const [more, setMore] = useState(false)
  const [off, setOff] = useState(() => {
    try {
      return !!localStorage.getItem(SEEN)
    } catch {
      return true
    }
  })
  // a computer has no home screen, and says so itself where it can be installed
  if (!how || off || !matchMedia('(pointer: coarse)').matches) return null
  const away = () => {
    remember(SEEN, '1')
    setOff(true)
  }
  return (
    <Card className="cp-onphone">
      <img src={icon} alt="" />
      <div className="cp-grow">
        <h2 className="cp-h sm">Install the app</h2>
        {more && how !== 'prompt' ? <Ways how={how} /> : <Btn small as="lead" onClick={() => (how === 'prompt' ? go() : setMore(true))}>{how === 'prompt' ? 'Install' : 'Show instructions'}</Btn>}
      </div>
      <Btn small as="plain" icon="Not now" onClick={away}><X size={18} /></Btn>
    </Card>
  )
}
