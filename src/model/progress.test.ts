import { describe, expect, it } from 'vitest'
import { timesheet, timesheetRows, weekOf, weeksLogged } from './progress'

describe('the timesheet', () => {
  const day = (date: string, engineer: string, hours: number, people = 1) => ({ id: date + engineer, date, engineer, hours, people, notes: '', holdUps: '', stages: {}, overall: 0 })
  const pr = { stages: [], days: [day('2026-06-01', 'A. Example', 8), day('2026-06-03', 'a. example ', 6.5, 2), day('2026-06-03', 'B. Example', 4), day('2026-06-07', 'B. Example', 3), day('2026-06-08', 'A. Example', 9)] }

  it('adds up each person for each day of the week, Monday to Sunday', () => {
    expect(weekOf('2026-06-07')).toBe('2026-06-01')
    expect(weekOf('2026-06-08')).toBe('2026-06-08')
    expect(weeksLogged(pr)).toEqual(['2026-06-08', '2026-06-01'])
    expect(timesheet(pr, '2026-06-01')).toEqual([
      { engineer: 'A. Example', days: [8, 0, 6.5, 0, 0, 0, 0], total: 14.5, shared: true },
      { engineer: 'B. Example', days: [0, 0, 4, 0, 0, 0, 3], total: 7, shared: false },
    ])
  })

  it('has every week in the spreadsheet, the first one first', () => {
    expect(timesheetRows(pr).slice(1).map((r) => [r[0], r[1], r[9]])).toEqual([
      ['2026-06-01', 'A. Example', 14.5],
      ['2026-06-01', 'B. Example', 7],
      ['2026-06-08', 'A. Example', 9],
    ])
    expect(timesheet(undefined, '2026-06-01')).toEqual([])
  })
})
