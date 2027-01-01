// Back from the card company's page, where somebody has paid for something, given a card or looked at their receipts. Fetched only by whoever
// comes back from there: nobody else has anything to do with it, and it is not to be waited for before the first page.

import { ask, check, db, here } from './api'
import { cardName } from './card'
import { pounds } from './state'

/** Ask something again until there is an answer to it, for a few seconds. */
async function until<T>(goes: number, every: number, look: () => Promise<T | undefined>): Promise<T | undefined> {
  for (let go = 0; go < goes; go++) {
    if (go) await new Promise((r) => setTimeout(r, every))
    const got = await look().catch(() => undefined)
    if (got !== undefined) return got
  }
  return undefined
}
/** What the server makes of a card that has just been given: it asks the card company itself, and does not wait to be told. `why`: what was owed was tried on it, and would not go through. */
const cardGiven = () => until(4, 1500, () => ask<{ why?: string }>('billing', { do: 'look' }))

/** Back from paying, or from giving a card. What is said of it, if anything. */
export async function backFromPaying(): Promise<string | undefined> {
  const q = new URLSearchParams(location.search)
  const card = q.get('card')
  const ai = q.get('ai')
  if (card || ai) {
    history.replaceState(null, '', here())
    if (card === '0' || ai === '0') return card ? 'Your card has not been changed.' : 'Nothing has been paid, and no card has been added.'
    const got = await cardGiven()
    const me = await check()
    if (!got) return 'Your card has not reached us yet. It can take a few minutes, and then it shows on your Account page.'
    if (got.why) return got.why
    const has = me?.membership?.card
    if (card) return has ? `From now on, ${cardName(has)} pays.` : 'Your card has been saved.'
    const { lookForAi } = await import('../ai/ask')
    const can = await lookForAi()
    return can?.may && !can.why ? 'The AI is ready.' : undefined
  }
  const paid = q.get('paid')
  const request = q.get('request')
  const credit = q.get('credit')
  if (q.has('back')) {
    // from the page for cards and receipts, where they may have changed something
    history.replaceState(null, '', here())
    setTimeout(() => void check(), 1500)
    return undefined
  }
  if (credit) {
    history.replaceState(null, '', here())
    if (credit === '0') return 'Nothing has been paid.'
    const { lookForAi } = await import('../ai/ask')
    for (let go = 0; go < 4; go++) {
      try {
        // asking for no amount has the server look for whatever has been paid that it has not been told of yet
        await ask('billing', { do: 'ai-credit' })
        const can = await lookForAi()
        if (can?.pence !== undefined) return `Your credit is in. You have ${pounds(Math.round(can.pence))} for the AI.`
      } catch {
        // it is asked again
      }
      await new Promise((r) => setTimeout(r, 1500))
    }
    return 'Your payment has not reached us yet. It can take a few minutes, and then it shows on your Account page.'
  }
  if (!paid && !request) return undefined
  history.replaceState(null, '', here())
  if (paid === '0') return 'Nothing has been paid.'
  // whatever has been paid for is looked up there at once, so that nobody waits for word of it to come
  if (paid) await ask('billing', { do: 'look' }).catch(() => {})
  for (let go = 0; go < 10; go++) {
    if (request) {
      const { data } = await db.from('requests').select('status').eq('id', request).maybeSingle()
      if (data && data.status !== 'draft') return 'Your request has been sent.'
      if (go === 4) return 'If you have paid, your request will show as sent in a minute.'
    } else {
      const me = await check()
      if (me?.may) return go || me.membership ? 'Your membership is up to date. Thank you.' : undefined
    }
    await new Promise((r) => setTimeout(r, 1200))
  }
  return 'Your payment has not reached us yet. It can take a few minutes: this page will catch up by itself.'
}
