// What there is to try of the AI: it goes with the rest of what there is to try (src/try/tasks.ts). The page is what it is for, but all
// of it can be gone through without it as well. It is said to the AI there as the page says it (chat.ts), and what the AI wants done is
// done to the job by the same tools.

import { useAccount } from '../account/state'
import { openAt } from '../features/jobs'
import { isAside } from '../model/store'
import type { ID, Project } from '../model/types'
import type { Row, Tables } from '../tour/server'
import { COPIES, FIRMS, JOBS, WHO } from '../try/people'
import type { Task } from '../try/tasks'
import { openAi } from './state'

/** How often it has had this done by the app for somebody, and said something about it afterwards. */
export function had(t: Tables, who: string, tool: string): number {
  const chats = t.ai_chats.filter((c) => c.owner_id === who).map((c) => t.ai_said.filter((x) => x.chat_id === c.id))
  return chats.reduce((n, lines) => n + lines.filter((x: Row, i) => x.who === 'did' && x.more?.name === tool && !x.more.wrong && !x.more.dropped && lines.slice(i).some((y) => y.who === 'ai')).length, 0)
}
/** Beside a job that is open. */
const beside = (id: string) => () => void openAt(id, { tab: 'model' }).then(openAi)
const store = () => import('../model/store').then((m) => m.useStore.getState())

/** Say this to it, wait until it has done with it, and give back what it said. */
async function tell(words: string): Promise<string> {
  const [{ send }, { useAi }, { lookForAi }] = await Promise.all([import('./chat'), import('./state'), import('./ask')])
  if (!(await lookForAi())?.may) throw new Error('The AI is not there for them.')
  useAi.setState({ draft: { words, pics: [] } })
  await send()
  const { trouble, said } = useAi.getState()
  if (trouble) throw new Error(trouble)
  return said.findLast((x) => x.who === 'ai')?.words ?? ''
}
async function open(id: string): Promise<Project> {
  await (await store()).openProject(id)
  const { project } = await store()
  if (project?.id !== id) throw new Error('The build could not be opened.')
  return project
}
/** Done as the one it is for, and as nobody else. With nobody made up there it would be the creator's own jobs that it is done to, so it is not done at all. */
const as = (who: ID, fn: () => Promise<void>) => async () => {
  const { me } = useAccount.getState()
  if (!isAside() || !me?.madeUp || me.id !== who) throw new Error('The one who does that is not there.')
  await fn()
}
/** The one that Robin had it write. */
const theirLesson = (t: Tables): Row | undefined => t.lessons.find((x) => x.by_id === WHO.trade)
const sockets = (p: Project | null) => p?.points.filter((x) => x.kind === 'socket2' && x.circuitId).length ?? 0

export const AI_TASKS: Task[] = [
  {
    id: 'boss/ai', who: 'boss', part: 'The AI', name: 'Have the AI build a house, then put a socket in it', go: beside(JOBS.mill),
    say: 'Press the plus under the box, then Build a property. Say anything about it, choose A new one, and press Build it. It is made up here, so nothing goes to anybody and nothing is paid for: whatever it is told, it puts up the same bungalow. Then write: put a double socket in the kitchen. Undo it all takes that out again.',
    worked: (now, was) => {
      const made = now.jobs.filter((j) => j.firm_id === FIRMS.carter && !j.deleted_at && !was.jobs.some((x) => x.firm_id === j.firm_id && x.id === j.id))
      if (!made.some((j) => (j.data as Project).buildings.some((b) => b.levels.some((l) => l.rooms.length > 3))) || !had(now, WHO.boss, 'build')) return made.length ? 'There is a new build, but the AI has not built a house on it.' : 'There is no new build.'
      return had(now, WHO.boss, 'build') > 1 ? undefined : 'The house is there. It has not been asked to put anything in it yet.'
    },
    run: as(WHO.boss, async () => {
      const [{ startJob }, { noJob }, { buildWords, firstWish }, { newChat, canUndo, undoAll }] = await Promise.all([import('../features/jobs'), import('../model/jobstart'), import('./buildWords'), import('./chat')])
      newChat()
      if (!(await startJob({ ...noJob('house'), name: 'A house by the AI' }))) throw new Error('The build could not be started.')
      await tell(buildWords({ ...firstWish(), more: 'A small bungalow.' }, { pics: 0 }))
      const n = sockets((await store()).project)
      if (!n) throw new Error('It was built, but there is not a socket in it that is wired.')
      await tell('Put a double socket in the kitchen')
      if (sockets((await store()).project) !== n + 1) throw new Error('There is not one more socket, wired, than there was.')
      if (!canUndo()) throw new Error('It cannot be taken out again.')
      undoAll()
      if (sockets((await store()).project) !== n) throw new Error('It was not taken out again.')
    }),
  },
  {
    id: 'owner/ai', who: 'owner', part: 'The AI', name: 'Have the AI make a note', go: beside(JOBS.weir),
    say: 'Write: remind me to order the isolator. Then press the arrow. It is on the Notes page of the build, as something to do.',
    worked: (now) => (had(now, WHO.owner, 'note') ? undefined : 'It has not made a note yet.'),
    run: as(WHO.owner, async () => {
      const n = (await open(JOBS.weir)).notebook?.length ?? 0
      await tell('Remind me to order the isolator')
      if (((await store()).project!.notebook?.length ?? 0) !== n + 1) throw new Error('There is no new note on the build.')
    }),
  },
  {
    id: 'owner/ai-job', who: 'owner', part: 'The AI', name: 'Have the AI make a job, scene by scene', go: beside(JOBS.weir),
    say: 'Write: make a job for putting a double socket in the kitchen. Then press the arrow. It goes to each scene as it makes it, and leaves you at the first: Next and Back go through them. It is under Jobs on that build. It is made up here, so one more of something in a room is the only job it knows.',
    worked: (now) => (had(now, WHO.owner, 'jobs') ? undefined : 'It has not made a job yet.'),
    run: as(WHO.owner, async () => {
      const n = (await open(JOBS.weir)).explains?.length ?? 0
      await tell('Make a job for putting a double socket in the kitchen')
      const all = (await store()).project!.explains ?? []
      if (all.length !== n + 1 || !all.some((e) => e.steps.length > 1 && e.steps.every((s) => s.lit?.length))) throw new Error('There is no new job on the build, with something lit up in each of its scenes.')
      const { canUndo, undoAll } = await import('./chat')
      if (!canUndo()) throw new Error('It cannot be taken back again.')
      undoAll()
      if (((await store()).project!.explains?.length ?? 0) !== n) throw new Error('It was not taken back again.')
    }),
  },
  {
    id: 'site/ai-job', who: 'site', part: 'The AI', name: 'Have the AI show a job that you would like done', go: beside(COPIES.site),
    say: 'Write: make a job that shows where I want a socket. Then press the arrow. It puts it where it could go, scene by scene, and leaves you at the first. Nothing goes to anybody until you press Send on it.',
    worked: (now) => (had(now, WHO.site, 'jobs') ? undefined : 'It has not made a job yet.'),
    run: as(WHO.site, async () => {
      const n = (await open(COPIES.site)).explains?.length ?? 0
      await tell('Make a job that shows where I want a socket')
      const all = (await store()).project!.explains ?? []
      if (all.length !== n + 1 || !all.some((e) => e.own && !e.sent)) throw new Error('There is no job on their build that is waiting to be sent.')
    }),
  },
  {
    id: 'owner/ai-make', who: 'owner', part: 'The AI', name: 'Have the AI make a chair for the library', go: beside(JOBS.weir),
    say: 'Write: make a gaming chair. It is drawn, put right and shown in the chat, and is in your library under Items. Press Put it in under it, then tap where it goes on the drawing. It is made up here, so it makes the same chair whatever it is asked for.',
    worked: (now) => (had(now, WHO.owner, 'make') ? undefined : 'It has not made anything yet.'),
    run: as(WHO.owner, async () => {
      const [{ madeNow }, { CHAIR }] = await Promise.all([import('../model/made'), import('../tour/aChair')])
      await open(JOBS.weir)
      const said = await tell('Make a gaming chair')
      if (!madeNow().some((t) => t.name === CHAIR.name)) throw new Error('There is no such chair in the library.')
      if (!said.includes('in your library')) throw new Error('It did not say where it is.')
    }),
  },
  {
    id: 'staff/ai', who: 'staff', part: 'The AI', name: 'Ask the AI what is wrong with a circuit', go: beside(JOBS.weir),
    say: 'Press Check the circuits on this build against BS 7671, then the arrow. Then put a breaker on one of them that is too big for its cable, on the Circuits page, and ask it again: it says which, and what is wrong with it.',
    worked: (now) => (had(now, WHO.staff, 'read_build') ? undefined : 'It has not read the build yet.'),
    run: as(WHO.staff, async () => {
      const c = (await open(JOBS.weir)).circuits.find((x) => x.kind === 'lighting')
      if (!c) throw new Error('There is no circuit to try this with.')
      const before = await tell('Check the circuits on this build against BS 7671')
      ;(await store()).mutate((d) => void (d.circuits.find((x) => x.id === c.id)!.ocpd.rating = 63))
      const after = await tell('Check the circuits on this build against BS 7671')
      ;(await store()).undo()
      if (after === before || !after.includes(`**${c.name}**`)) throw new Error('It did not say what is wrong with it.')
    }),
  },
  {
    id: 'trade/ai', who: 'trade', part: 'The AI', name: 'Have the AI write a lesson, and send it', go: beside(JOBS.half),
    say: 'Write: a lesson on the chart at a board, and send it. Then press the arrow. Here it only knows the one, whatever it is asked for. It is under Learning, with yours, and it has gone to Alex and to nobody else. Be Alex to say yes or no to it.',
    worked: (now) => (theirLesson(now) ? (theirLesson(now)!.state === 'draft' ? 'The lesson is written. It has not been sent yet.' : undefined) : 'It has not written a lesson yet.'),
    run: as(WHO.trade, async () => {
      await open(JOBS.half)
      const said = await tell('Write a lesson on the chart at a board, and send it')
      if (!said.includes('to nobody else')) throw new Error(`It has not gone. ${said}`)
    }),
  },
]
