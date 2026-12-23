// Somebody has opened a link that the creator gave them. They are not signed in: the code in the link is
// what says who they are.
import { answer, makeKit } from '../_shared/kit.ts'
import { follow } from '../_shared/joining.ts'

declare const Deno: { env: { get(name: string): string | undefined }; serve(fn: (req: Request) => Promise<Response>): void }

Deno.serve(answer(makeKit((x) => Deno.env.get(x)), async (k, req) => follow(k, (await req.json().catch(() => ({}))) as Record<string, unknown>)))
