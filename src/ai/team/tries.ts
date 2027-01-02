// What there is to try of the AI on the company's own side of the app: it goes with the rest of what there is to try (src/try/tasks.ts).
// It is said to the AI there as the page says it (chat.ts), and what it wants done is done to the made-up company by the section itself.

import { useAccount } from '../../account/state'
import type { Tables as Lists, Table } from '../../certiphase/model/types'
import type { Place } from '../../certiphase/ui/nav'
import { ALEX, SAM, team, TOM } from '../../try/team/now'
import type { Task } from '../../try/tasks'
import { had } from '../tries'
import { openTeamAi, useTeamAi } from './state'

const IDS = { employee: SAM, certiphase: ALEX } as const
type Who = keyof typeof IDS

/** To the page there, with the chat open. The page puts away what lies over it as it comes up, so the chat is opened once it has. */
const at = (place: Place) => async (): Promise<void> => {
  await (await import('../../try/team/visit')).goTo(place)
  await new Promise((done) => setTimeout(done, 80))
  openTeamAi()
}
/** Done as the one it is for, and as nobody else. With nobody made up there it would be the real company that it is done to, so it is not done at all. */
const as = (who: Who, fn: () => Promise<void>) => async () => {
  const { isThere, settled } = await import('../../try/team/visit')
  const { me } = useAccount.getState()
  if (!isThere(who) || !me?.madeUp || me.id !== IDS[who]) throw new Error('The one who does that is not there.')
  await settled()
  await fn()
  await settled()
}
const done = (who: Who, tool: string): boolean => !!team.ai && had(team.ai, IDS[who], tool) > 0
const rows = <T extends Table>(t: T): Lists[T][] => Object.values(team.world!.all[t]) as Lists[T][]

/** Say this to it, and wait until it has done with it. What is in the way of something is told first, and it is done all the same once they say so. */
async function tell(words: string): Promise<void> {
  const [{ engine }, { lookForTeamAi }, { settled }] = await Promise.all([import('./chat'), import('./ask'), import('../../try/team/visit')])
  if (!(await lookForTeamAi())?.may) throw new Error('The AI is not there for them.')
  for (const say of [words, 'Do it anyway']) {
    useTeamAi.setState({ draft: { words: say, pics: [] } })
    await engine.send()
    await settled()
    const { trouble, said } = useTeamAi.getState()
    if (trouble) throw new Error(trouble)
    if (!/do it anyway/.test(said.findLast((x) => x.who === 'ai')?.words ?? '')) return
  }
  throw new Error('It was not done, though it was told to do it anyway.')
}
/** All that it has done for that is taken back. */
async function takeBack(): Promise<void> {
  const [{ canUndo, undoAll }, { settled }] = await Promise.all([import('./chat'), import('../../try/team/visit')])
  if (!canUndo()) throw new Error('It cannot be taken back again.')
  await undoAll()
  await settled()
}

export const TEAM_AI_TASKS: Task[] = [
  {
    id: 'employee/ai', who: 'employee', part: 'The AI', name: 'Have the AI put down your hours', go: at({ page: 'times' }),
    say: 'Write: put down 8 to 4:30 for yesterday, with half an hour for lunch. Then press the arrow. Where there are hours down for then already it says so first, and does it once you write: do it anyway. Undo it all takes them out again. It is made up here, so it only knows a few things.',
    worked: () => (done('employee', 'cp_hours') ? undefined : 'It has not put any hours down yet.'),
    run: as('employee', async () => {
      const mine = () => rows('times').filter((t) => t.staff_id === SAM).length
      const n = mine()
      await tell('Put down 8 to 4:30 for yesterday, with half an hour for lunch')
      if (mine() !== n + 1) throw new Error('There is not one more entry on their timesheet.')
      await takeBack()
      if (mine() !== n) throw new Error('It was not taken out again.')
    }),
  },
  {
    id: 'employee/ai-receipt', who: 'employee', part: 'The AI', name: 'Send the AI a receipt', go: at({ page: 'home' }),
    say: 'Press the plus under the box, then Receipt, and choose any picture. Press the arrow. It is filed on the job that Sam is on, and Alex has it to approve. It is made up here, so it cannot read it: whatever the picture is of, it comes to £24.60.',
    worked: () => (done('employee', 'cp_cost') ? undefined : 'It has not filed a receipt yet.'),
  },
  {
    id: 'certiphase/ai', who: 'certiphase', part: 'The AI', name: 'Have the AI put in a job and book it', go: at({ page: 'home' }),
    say: 'Write: put in a job for a new client and book it for Thursday morning. Then press the arrow. If Sam is busy then it says so first, and does it once you write: do it anyway. It is made up here, so it makes up who the job is for as well. Undo it all takes the job, the visit and the client out again.',
    worked: () => (done('certiphase', 'cp_job') ? undefined : 'It has not put a job in yet.'),
    run: as('certiphase', async () => {
      const n = () => [rows('jobs').length, rows('clients').length, rows('visits').length].join()
      const was = n()
      await tell('Put in a job for a new client and book it for Thursday morning')
      const job = rows('jobs').find((j) => !team.was!.all.jobs[j.id] && rows('visits').some((v) => v.job_id === j.id) && j.by_id === ALEX && rows('clients').some((c) => c.id === j.client_id && !team.was!.all.clients[c.id]))
      if (n() === was || !job?.number) throw new Error('There is no new job with a number, a visit and a new client.')
      await takeBack()
      if (n() !== was) throw new Error('It was not all taken out again.')
    }),
  },
  {
    id: 'certiphase/ai-hours', who: 'certiphase', part: 'The AI', name: 'Have the AI put hours right', go: at({ page: 'home' }),
    say: 'Write: I worked 6 hours on my last job, not 10. Then press the arrow. It changes the hours that are on that job, and adds nothing beside them. Undo it all puts them back.',
    worked: () => (done('certiphase', 'cp_hours') ? undefined : 'It has not changed any hours yet.'),
    run: as('certiphase', async () => {
      const long = () => JSON.stringify(rows('times').map((t) => [t.id, t.starts, t.ends, t.break_mins]).sort())
      const was = long()
      const n = rows('times').length
      await tell('I worked 6 hours on my last job, not 10')
      if (rows('times').length !== n) throw new Error('There are more entries than there were, or fewer.')
      if (long() === was) throw new Error('No hours have been changed.')
      await takeBack()
      if (long() !== was) throw new Error('They were not put back.')
    }),
  },
  {
    id: 'certiphase/ai-all', who: 'certiphase', part: 'The AI', name: 'Switch the AI on or off for your employees', go: () => void import('../../try/team/visit').then((v) => v.goTo({ page: 'ai' })),
    say: 'There is a switch beside each name, and one at the top for all of them. Switch one off: go in as them, and Ask AI is not there.',
    worked: () => (team.ai?.ai_people.some((x) => x.certiphase === false) ? undefined : 'It is still on for everybody.'),
    run: as('certiphase', async () => {
      const [{ giveAll }, { theHost }] = await Promise.all([import('./People'), import('../../certiphase/data/store')])
      const people = async () => (await theHost().backend.accounts()).filter((a) => a.certiphase && a.id !== ALEX)
      const back = await giveAll(await people(), false)
      if ((await people()).some((a) => a.ai_certiphase)) throw new Error('Somebody still has it.')
      await back()
      if ((await people()).some((a) => !a.ai_certiphase)) throw new Error('It did not come back for everybody.')
      const { give } = await import('./People')
      await give((await people()).find((a) => a.id === TOM)!, 'certiphase', false)
    }),
  },
  {
    id: 'certiphase/ai-who', who: 'certiphase', part: 'The AI', name: 'Say what the AI does for somebody', go: () => void import('../../try/team/visit').then((v) => v.goTo({ page: 'ai' })),
    say: 'Beside Sam Carter press What it does. Switch off one of the things that it does for them, or press Their own and lock one of the Claudes. It is so for Sam from then on: go in as them, and it is not there to be had.',
    worked: () => (team.ai?.ai_people.some((x) => x.off?.length || x.cp_open || x.open) ? undefined : 'Nothing has been said of what it does for anybody yet.'),
    run: as('certiphase', async () => {
      const { say } = await import('../../account/aiPeople')
      await say(SAM, { off: ['team_leave'] })
    }),
  },
]
