// Called by the app for anything about somebody's own membership, their firm's engineers, or a request.
import { answer, caller, Fail, makeKit, needId } from '../_shared/kit.ts'
import { addEngineer, inviteCustomer, setEngineer } from '../_shared/joining.ts'
import { begin, buyCredit, packageFor, payRequest, portal } from '../_shared/money.ts'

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
      case 'ai-credit':
        return buyCredit(k, who, body.pounds)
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
