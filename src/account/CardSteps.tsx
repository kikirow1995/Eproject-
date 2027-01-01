// Taking payments by card: what has been done about it, and what whoever runs the app has to do once. The app sets up everything at Stripe that it needs by itself,
// so there is one key to give it and nothing else.

import { type ReactNode, useEffect, useState } from 'react'
import { ask } from './api'
import './photo.css'

interface Cards {
  state: 'none' | 'wrong' | 'pretend' | 'real'
  /** Stripe will take payments for them, and have been told where to send the money. */
  takes?: boolean
  pays?: boolean
  /** Stripe send word of each payment. */
  told?: boolean
}
const LOOKS: Record<Cards['state'], [string, string]> = { none: ['warn', 'Not set up yet'], wrong: ['bad', 'The key was not accepted'], pretend: ['accent', 'Trying it, with pretend cards'], real: ['ok', 'On'] }
const At = ({ to, children }: { to: string; children: ReactNode }) => (
  <a href={`https://dashboard.stripe.com/${to}`} target="_blank" rel="noreferrer">
    {children}
  </a>
)
/** Where the key goes, which is the same the first time and every time it is changed. */
const Key = ({ live }: { live: boolean }) => (
  <>
    <li>
      Open Stripe’s page of <At to={live ? 'apikeys' : 'test/apikeys'}>API keys</At> and copy the <b>Secret key</b>. {live ? 'It starts' : 'To try it with pretend cards first, use the one that starts'} <code>{live ? 'sk_live_' : 'sk_test_'}</code>
      {live ? '.' : '. For real payments, the one that starts sk_live_.'}
    </li>
    <li>
      On GitHub, open this app’s repository, then <b>Settings</b>, <b>Secrets and variables</b>, <b>Actions</b>. {live ? 'Change the secret called' : 'Add a secret called'} <code>STRIPE_SECRET_KEY</code> {live ? 'to the new key' : 'with the key in it'}. Never send the key to anybody, or put it in a chat.
    </li>
    <li>
      Go to <b>Actions</b>, <b>Set up accounts</b>, and press <b>Run workflow</b>. When it has finished, this page says so.
    </li>
  </>
)

export function CardPayments() {
  const [it, setIt] = useState<Cards>()
  useEffect(() => {
    void ask<Cards>('billing', { do: 'cards' }).then((x) => 'state' in x && setIt(x)).catch((e: unknown) => console.warn('How card payments stand could not be asked:', e))
  }, [])
  if (!it) return null
  const [tone, word] = LOOKS[it.state]
  return (
    <div className="card col gap12" data-tour="card-payments">
      <div className="row between wrap" style={{ gap: 8 }}>
        <h3>Card payments</h3>
        <span className={`chip ${tone}`}>{word}</span>
      </div>
      {it.state === 'none' && (
        <>
          <p>Nobody can pay by card until this has been done, once. Until then you can let people in free, and give them credit for the AI.</p>
          <ol className="ai-steps">
            <li>
              Make an account with <At to="register">Stripe</At>, who take the payments. Fill in your business details and the bank account that the money is to go to. It is free: they keep a little of each payment, which for a UK card is 1.5% and 20p.
            </li>
            <Key live={false} />
          </ol>
          <p className="small muted">That is all there is to do. The app sets up the prices, the receipts and the rest of it at Stripe by itself.</p>
        </>
      )}
      {it.state === 'wrong' && (
        <>
          <p>Stripe did not accept the key. It may not all have been copied, or it has been changed at Stripe since. Put it in again.</p>
          <ol className="ai-steps">
            <Key live />
          </ol>
        </>
      )}
      {it.state === 'pretend' && (
        <>
          <p>
            Everything works, and no money is taken. Sign in as somebody who pays and use the card number <b>4242 4242 4242 4242</b>, any date to come, and any three numbers. To see one refused, use <b>4000 0000 0000 0341</b>.
          </p>
          <p>When you are ready for real payments:</p>
          <ol className="ai-steps">
            <Key live />
          </ol>
          <p className="small muted">What was paid with pretend cards then no longer counts: whoever paid with one is asked for a real one.</p>
        </>
      )}
      {it.state === 'real' && (
        <>
          <p>People can pay by card, and Stripe send the money to your bank. Each of them sees the card they pay by on their own Account page, and can change it there.</p>
          {it.takes === false && (
            <div className="issue fail">
              <span>
                Stripe are not taking payments for you yet: they need something more from you. It says what on <At to="">your Stripe page</At>.
              </span>
            </div>
          )}
          {it.pays === false && (
            <div className="issue warn">
              <span>
                Stripe are holding on to the money: they need your bank details, or something else from you. It says what on <At to="">your Stripe page</At>.
              </span>
            </div>
          )}
          {it.told === false && <p className="small muted">Stripe could not be set to send word of each payment. The app looks for itself instead whenever somebody is using it, so nothing is lost, but it can show a little later.</p>}
        </>
      )}
    </div>
  )
}
