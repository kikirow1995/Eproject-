// A session at Anthropic that has come to a stop. For a moment after it has sent word of that it still says of itself that it is at
// work, and for as long as it does it cannot be deleted: so it is asked again, and not taken at its word.

import Claude from './claude.js'

type Its = InstanceType<typeof Claude>

export const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))

/** How it stands once it has settled, with what it has cost by then. However it stands after a couple of seconds, and nothing where that cannot be asked. */
export async function settled(claude: Its, session: string) {
  for (let n = 1; ; n++) {
    const s = await claude.beta.sessions.retrieve(session).catch(() => undefined)
    if (s?.status !== 'running' || n > 8) return s
    await wait(250)
  }
}
/** Delete all that there is of it there, and say whether it has gone. */
export async function gone(claude: Its, session: string): Promise<boolean> {
  for (let n = 1; ; n++) {
    try {
      await claude.beta.sessions.delete(session)
      return true
    } catch (e) {
      if (e instanceof Claude.NotFoundError) return true
      if (!(e instanceof Claude.BadRequestError) || n > 4) {
        console.error('not deleted:', session, e)
        return false
      }
      await wait(400)
    }
  }
}
