// Messages from the card company: somebody has paid, a payment has failed, somebody has left.
import { hookSecrets } from '../_shared/cards.ts'
import { makeKit } from '../_shared/kit.ts'
import { heard, signed } from '../_shared/money.ts'

declare const Deno: { env: { get(name: string): string | undefined }; serve(fn: (req: Request) => Promise<Response>): void }

const k = makeKit((x) => Deno.env.get(x))

Deno.serve(async (req) => {
  const body = await req.text()
  const header = req.headers.get('stripe-signature')
  let theirs = false
  if (req.method === 'POST' && header) for (const secret of await hookSecrets(k).catch((e) => (console.error(e), []))) theirs ||= await signed(body, header, secret)
  if (!theirs) return new Response('not from the card company', { status: 400 })
  try {
    await heard(k, JSON.parse(body))
    return new Response('ok')
  } catch (e) {
    // it is sent again later when it is not answered with a yes
    console.error(e)
    return new Response('try again', { status: 500 })
  }
})
