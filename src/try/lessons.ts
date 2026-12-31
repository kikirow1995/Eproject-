// The lessons in the made-up world: its creator has said yes to all of those that come with the app but the last, which is still waiting. So
// there is something for whoever learns there to learn from, and something for the creator to say yes or no to.

import { MADE_UP } from '../account/state'
import { readyLessons } from '../learn/ready'
import type { Row } from '../tour/server'
import { WHO } from './people'

export const ago = (days: number): string => new Date(Date.now() - days * 86400000).toISOString()
const SAID = { by_id: WHO.boss, by_name: '', v: 1, state: 'used', answer: '', new_to_them: false, from_id: null, from_v: null, was: null }
export async function madeLessons(): Promise<Row[]> {
  const on = ago(45)
  return (await readyLessons()).slice(0, -1).map(({ id: ready, v: _v, ...data }, i) => ({ id: MADE_UP + String(800 + i).padStart(12, '0'), ...SAID, ready, data, made_at: on, changed_at: on }))
}
