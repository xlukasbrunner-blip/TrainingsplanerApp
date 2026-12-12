import { expect, it } from 'vitest'
import { adjustTimer, isDue, isTooLate, remainingSec, startTimer } from './timer'

const t = startTimer(90, 'Dips', 1_000_000)

it('rechnet mit Zeitstempeln, auch nach einer Unterbrechung', () => {
  expect(remainingSec(t, 1_000_000)).toBe(90)
  expect(remainingSec(t, 1_060_000)).toBe(30)
  expect(remainingSec(t, 1_100_000)).toBe(-10)
})

it('gibt genau einmal Signal', () => {
  expect(isDue(t, 1_089_999)).toBe(false)
  expect(isDue(t, 1_090_000)).toBe(true)
  expect(isDue({ ...t, signaled: true }, 1_095_000)).toBe(false)
  expect(isTooLate(t, 1_095_000)).toBe(false)
  expect(isTooLate(t, 1_200_000)).toBe(true)
})

it('verlängert und verkürzt', () => {
  expect(remainingSec(adjustTimer(t, 15, 1_000_000), 1_000_000)).toBe(105)
  expect(remainingSec(adjustTimer(t, -15, 1_085_000), 1_085_000)).toBe(0)
  const extended = adjustTimer({ ...t, signaled: true }, 15, 1_100_000)
  expect(remainingSec(extended, 1_100_000)).toBe(15)
  expect(extended.signaled).toBe(false)
})
