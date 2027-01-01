// What is asked for of a job on a build, in the one word that it goes by: apart from what does it, which is only fetched when there is one to do.

type Bag = Record<string, unknown>
const bag = (x: unknown): Bag => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Bag) : {})

const DO = { new: 'new', make: 'new', create: 'new', add: 'new', change: 'change', edit: 'change', update: 'change', look: 'look', see: 'look', go: 'go', show: 'go', open: 'go', done: 'done', finish: 'done', undone: 'undone', delete: 'delete', remove: 'delete' } as const
export type Doing = (typeof DO)[keyof typeof DO]
/** Which of the things that can be done to a job was asked for. */
export const doingOf = (x: unknown): Doing | undefined => (DO as Partial<Record<string, Doing>>)[String(bag(x).do ?? '').trim().toLowerCase()]

/** What a job goes by in the chat that it was made in, where whatever has been made is kept with the line about it. Nothing in the library is called anything like it. */
export const asMade = (id: string): string => `job_${id}`
export const jobMade = (made: string): string | undefined => (made.startsWith('job_') ? made.slice(4) : undefined)

/** What of a scene can be changed with nothing on the drawing to be looked at again. */
const IN_WORDS = new Set(['n', 'words', 'delete', 'to'])
const scenesOf = (x: unknown): unknown[] => {
  const s = bag(x).scenes
  return Array.isArray(s) ? s : s ? [s] : []
}
/** Scenes of it are made, or put another way: that is done on the screen, in front of whoever is looking. */
export const makesScenes = (x: unknown): boolean => doingOf(x) === 'new' || (doingOf(x) === 'change' && scenesOf(x).some((s) => bag(s).n === undefined || Object.keys(bag(s)).some((k) => !IN_WORDS.has(k))))
