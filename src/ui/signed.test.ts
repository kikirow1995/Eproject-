import { expect, it } from 'vitest'
import { otherSide } from './kit'

it('puts a minus before a number and takes it off again, and begins one with it where there is none yet', () => {
  expect(['200', '-200', '', '0', '-', '12.5', ' 7 ', '−3'].map(otherSide)).toEqual(['-200', '200', '-', '-', '', '-12.5', '-7', '3'])
})
