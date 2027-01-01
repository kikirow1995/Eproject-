// Called by the app for anything about somebody's own membership, their firm's engineers, or a request.
import { answer, caller, Fail, makeKit, needId } from '../_shared/kit.ts'
import { addEngineer, inviteCustomer, setEngineer } from '../_shared/joining.ts'
import { cardsState, giveCard, payerOf } from '../_shared/cards.ts'
import { begin, look, packageFor, payRequest, portal, removeCard } from '../_shared/money.ts'
import { buyCredit, payOwed, sayNo, sayYes } from '../_shared/tab.ts'

declare const Deno: { env: { get(name: string): string | undefined }; serve(fn: (req: Request) => Promise<Response>): void }

Deno.serve(
  answer(makeKit((x) => Deno.env.get(x)), async (k, req) => {
    const who = await caller(k, req)
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    switch (body.do) {
      case 'start':
        return begin(k, who)
      case 'portal':
        return portal(k, who)
      case 'package': {
        const pack = who.role === 'customer' ? await packageFor(k, who.email, 'offered') : undefined
        if (!pack) throw new Fail('There is no package waiting for you.')
        return begin(k, who, pack)
      }
      case 'request':
        return payRequest(k, who, needId(body.id))
      case 'look':
        return look(k, who)
      case 'card':
        return giveCard(k, await payerOf(k, who))
      case 'no-card':
        return removeCard(k, who)
      case 'ai-yes':
        return sayYes(k, who)
      case 'ai-no':
        return sayNo(k, who)
      case 'ai-pay':
        return payOwed(k, who)
      case 'ai-credit':
        return buyCredit(k, who, body.pounds)
      case 'cards':
        return cardsState(k, who)
      case 'invite-customer':
        return inviteCustomer(k, who, body)
      case 'add-engineer':
        return addEngineer(k, who, body)
      case 'engineer':
        return setEngineer(k, who, body)
      default:
        throw new Fail('There is no such thing to do.')
    }
  }),
)
