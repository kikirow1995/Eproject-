// Called by the app to talk to Claude: see _shared/chat.ts.
import { chatFile, chatState, deleteChat, listen, results, send, stopChat } from '../_shared/chat.ts'
import { answer, caller, Fail, makeKit, needId } from '../_shared/kit.ts'

declare const Deno: { env: { get(name: string): string | undefined }; serve(fn: (req: Request) => Promise<Response>): void }

Deno.serve(
  answer(makeKit((x) => Deno.env.get(x)), async (k, req) => {
    const who = await caller(k, req)
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    switch (body.do) {
      case 'state':
        return chatState(k, who, body.side === 'certiphase' ? 'certiphase' : 'eproject')
      case 'file':
        return chatFile(k, who, body)
      case 'send':
        return send(k, who, body)
      case 'listen':
        return listen(k, who, body)
      case 'results':
        return results(k, who, body)
      case 'stop':
        return stopChat(k, who, needId(body.id))
      case 'delete':
        return deleteChat(k, who, needId(body.id))
      default:
        throw new Fail('There is no such thing to do.')
    }
  }),
)
