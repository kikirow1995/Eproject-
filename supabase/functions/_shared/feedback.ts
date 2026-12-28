// Reading what has been said about the app with a key, and not as anybody: for whoever helps the creator put it
// right, such as Claude. The key is switched on and off on the Feedback page. It cannot change anything, and what it
// gives has nobody's name or email address in it: only whether it came from a customer, an engineer or an employee.

import { Fail, fingerprint, isId, type Kit, type Row } from './kit.ts'

/** Addresses go from the words as well, where somebody has typed one or it was in an error. */
const bare = (x: unknown): unknown => (typeof x === 'string' ? x.replace(/[^\s@,;:<>"'()]+@[^\s@,;:<>"'()]+\.[a-z]{2,}/gi, '(an email address)') : x)

/**
 * With nothing asked for, what is still to be dealt with, the newest first. `all`: the rest of it too. `picture` and
 * `n`: one of the pictures that came with it.
 */
export async function readFeedback(k: Kit, req: Request): Promise<unknown> {
  const code = req.headers.get('x-feedback-key')?.trim() ?? ''
  const known = /^fb_[0-9a-f]{64}$/.test(code) && (await k.db(`feedback_key?code_hash=eq.${await fingerprint(code)}`, { method: 'PATCH', body: { used_at: new Date().toISOString() } })).length
  if (!known) throw new Fail('That key does not open this.', 401)
  const body = ((await req.json().catch(() => undefined)) ?? {}) as Row
  if (body.picture !== undefined) {
    const n = Number(body.n ?? 1)
    const got = isId(body.picture) && Number.isInteger(n) && n > 0 && n < 7 ? await k.file(`feedback/${body.picture}/${n}.jpg`) : undefined
    if (!got) throw new Fail('There is no such picture.', 404)
    return got
  }
  const rows = await k.db<(Row & { by: { role: string } | null; talk: { words: string }[] })[]>(
    `feedback?select=id,kind,words,place,device,trouble,pictures,status,talk,made_at,sent_at,by:profiles(role)${body.all === true ? '' : '&status=in.(new,looking)'}&order=sent_at.desc&limit=500`,
  )
  return { feedback: rows.map((x) => ({ ...x, by: x.by?.role ?? '', words: bare(x.words), trouble: bare(x.trouble), talk: x.talk.map((t) => ({ ...t, words: bare(t.words) })) })) }
}
