// Training in the made-up company, as the real one has it: the lessons that the creator of the made-up world has said yes to, shown by the same
// player, and what everybody in the company has completed of them. All of it is in memory, and gone with the page.

import type { LessonRow } from '../../account/lessons'
import type { Training } from '../../certiphase/model/training'
import type { ID } from '../../certiphase/model/types'
import { readyLessons } from '../../learn/ready'
import { shelves } from '../../learn/shelf'
import { type Shelf, trainingFrom } from '../../learn/training'
import { useStore } from '../../model/store'
import { ago, madeLessons } from '../lessons'
import { WHO } from '../people'
import { useTry } from '../state'
import type { World } from './backend'
import { PRIYA, SAM, team, TOM } from './now'

/** What each of them had completed already, by the name that the lesson has in the app, and how many days ago. */
export const BEFORE: [who: ID, lesson: string, days: number][] = [
  [SAM, 'safe-isolation-circuit', 38],
  [PRIYA, 'safe-isolation-circuit', 41],
  [PRIYA, 'ring-three-steps', 16],
  [TOM, 'safe-isolation-circuit', 9],
]

export function trainingIn(world: World, me: { id: ID; boss: boolean }): Training {
  const before = BEFORE.map(([who, lesson, days]) => ({ who, lesson, v: 1, at: ago(days) }))
  const since = () => world.completed ?? []
  const all = () => [...before.filter((x) => !since().some((y) => y.who === x.who && y.lesson === x.lesson)), ...since()]
  const mine = () => Object.fromEntries(all().filter((x) => x.who === me.id).map(({ lesson, v, at }) => [lesson, { v, at }]))
  let is: ReturnType<Shelf['now']> = { done: mine(), waits: 0 }
  const told = new Set<() => void>()
  const say = (more: Partial<typeof is>) => {
    is = { ...is, ...more }
    told.forEach((f) => f())
  }
  const shelf: Shelf = {
    now: () => is,
    watch(f) {
      told.add(f)
      if (!is.rows) void shelf.look().catch(() => {})
      return () => void told.delete(f)
    },
    async look() {
      // what whoever is the creator there has said yes to since, or no to, is so here as well
      const rows = ((team.account?.lessons ?? (await madeLessons())) as LessonRow[]).filter((x) => x.state !== 'draft')
      say({ rows: rows.map((x) => ({ ...x, id: x.ready ?? x.id })), waits: me.boss ? shelves(rows, await readyLessons(), WHO.boss).wait.length : 0 })
    },
    async tick(lesson, v) {
      const others = since().filter((x) => x.who !== me.id || x.lesson !== lesson)
      const was = since()
      const now = { who: me.id, lesson, v, at: new Date().toISOString() }
      world.completed = [...others, now]
      say({ done: mine() })
      return async () => {
        world.completed = [...since().filter((x) => x !== now), ...was.filter((x) => x.who === me.id && x.lesson === lesson)]
        say({ done: mine() })
      }
    },
    theme: () => useStore.getState().settings.theme,
  }
  return {
    ...trainingFrom(shelf),
    ...(me.boss
      ? {
          // they are said yes to in the app itself, by the one who is the creator there
          approve: () =>
            void import('../ways').then(async (w) => {
              await w.be('boss')
              if (useTry.getState().on === 'boss') useStore.getState().jump({ screen: 'learning' })
            }),
          completed: async () => all().map(({ who, lesson, at }) => ({ who, name: '', lesson, at })),
        }
      : {}),
  }
}
