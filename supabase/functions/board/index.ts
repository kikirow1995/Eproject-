// Called by the app to have the photos of a board read, and to ask how that is getting on.
import { boardState, lookAtBoard, startBoard, stopBoard } from '../_shared/board.ts'
import { answer, caller, Fail, makeKit, needId } from '../_shared/kit.ts'

declare const Deno: { env: { get(name: string): string | undefined }; serve(fn: (req: Request) => Promise<Response>): void }

Deno.serve(
  answer(makeKit((x) => Deno.env.get(x)), async (k, req) => {
    const who = await caller(k, req)
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    switch (body.do) {
      case 'state':
        return boardState(k, who)
      case 'start':
        return startBoard(k, who, needId(body.id))
      case 'look':
        return lookAtBoard(k, who, needId(body.id))
      case 'stop':
        return stopBoard(k, who, needId(body.id))
      default:
        throw new Fail('There is no such thing to do.')
    }
  }),
)
