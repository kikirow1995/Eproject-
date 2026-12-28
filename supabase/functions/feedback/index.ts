// What people have said about the app, for whoever has the key that the creator switched on.
import { answer, makeKit } from '../_shared/kit.ts'
import { readFeedback } from '../_shared/feedback.ts'

declare const Deno: { env: { get(name: string): string | undefined }; serve(fn: (req: Request) => Promise<Response>): void }

Deno.serve(answer(makeKit((x) => Deno.env.get(x)), readFeedback))
