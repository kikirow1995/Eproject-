// What the numbers beside the menu say once another day has begun.

import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { carry, type Op, type Who } from '../data/rules'
import { nothing, type Table } from '../model/types'
import { countsIn } from './counts'

const boss: Who = { id: 'boss', boss: true }

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 1, 8, 16, 0) }))
afterEach(() => void vi.useRealTimers())

it('counts again on another day, though nothing has been changed since', () => {
  const add = (all: ReturnType<typeof nothing>, t: Table, key: string, row: Record<string, unknown>) => carry(all, { id: key, do: 'add', t, key, row } as Op, boss, true)
  const all = add(add(add(nothing(), 'staff', 'boss', { name: 'Alex', active: true, boss: true }), 'staff', 'sam', { name: 'Sam Carter', active: true, boss: false }), 'todos', 't', { title: 'Van check', staff: ['sam'], starts_on: '2027-02-09' })
  expect(countsIn(all, 'sam', false).tasks).toBe(0)
  vi.setSystemTime(new Date(2027, 1, 9, 7, 30))
  expect(countsIn(all, 'sam', false).tasks).toBe(1)
})
