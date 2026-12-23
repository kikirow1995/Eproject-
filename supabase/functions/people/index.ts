// The creator's own controls: who is let in, on what terms, and who is not.
import { answer, caller, makeKit } from '../_shared/kit.ts'
import { creatorDoes } from '../_shared/joining.ts'

declare const Deno: { env: { get(name: string): string | undefined }; serve(fn: (req: Request) => Promise<Response>): void }

Deno.serve(answer(makeKit((x) => Deno.env.get(x)), async (k, req) => creatorDoes(k, await caller(k, req), (await req.json().catch(() => ({}))) as Record<string, unknown>)))
