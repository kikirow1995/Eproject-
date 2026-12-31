import { expect, it } from 'vitest'
import { startAgain } from './again'
import { useStore } from './store'

it('makes the same job again at another place, with nothing of the first one’s but how it is drawn', async () => {
  const st = () => useStore.getState()
  await st().init()
  await st().createProject('12 High Street')
  st().mutate((p) => void Object.assign(p, { ref: 'J12', notes: 'Key under the mat' }))
  const id = st().project!.id
  const made = await st().duplicateProject(id, (p) => {
    startAgain(p, {})
    p.name = '5 Station Road'
  })
  expect(st().index.map((m) => [m.name, m.ref])).toEqual([
    ['5 Station Road', ''],
    ['12 High Street', 'J12'],
  ])
  // the one that it was made from is as it was
  await st().openProject(id)
  expect(st().project).toMatchObject({ name: '12 High Street', ref: 'J12', notes: 'Key under the mat' })
  await st().openProject(made!)
  expect(st().project).toMatchObject({ name: '5 Station Road', ref: '', notes: '' })
})
