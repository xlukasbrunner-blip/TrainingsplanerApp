import { describe, expect, it } from 'vitest'
import type { MeasureType } from '../db/types'
import { parseQuickEntry } from './quickEntry'

const sets = (input: string, type: MeasureType, at: 'RIR' | 'RPE' = 'RIR') => {
  const r = parseQuickEntry(input, type, at)
  if (!r.ok) throw new Error(r.error)
  return r.sets
}
const fails = (input: string, type: MeasureType) => expect(parseQuickEntry(input, type, 'RIR').ok).toBe(false)

describe('Schnelleingabe', () => {
  it('versteht alle Formen aus der Tabelle', () => {
    expect(sets('180x8@2', 'weight')).toEqual([{ weightKg: 180, reps: 8, rir: 2 }])
    expect(sets('180*8@2', 'weight')).toEqual([{ weightKg: 180, reps: 8, rir: 2 }])
    expect(sets('8@1', 'bodyweight')).toEqual([{ reps: 8, rir: 1 }])
    expect(sets('+20x8@2', 'bodyweight')).toEqual([{ addedWeightKg: 20, reps: 8, rir: 2 }])
    expect(sets('30s@2', 'isometric')).toEqual([{ seconds: 30, rir: 2 }])
    expect(sets('+10x30s', 'isometric')).toEqual([{ addedWeightKg: 10, seconds: 30 }])
    expect(sets('50m 120kg 0:48', 'distance')).toEqual([{ distanceM: 50, weightKg: 120, seconds: 48 }])
    expect(sets('180x8@2; 180x8@2; 180x7@1', 'weight')).toEqual([
      { weightKg: 180, reps: 8, rir: 2 },
      { weightKg: 180, reps: 8, rir: 2 },
      { weightKg: 180, reps: 7, rir: 1 },
    ])
  })

  it('verträgt Komma, Leerzeichen, Malzeichen und fehlendes RIR', () => {
    expect(sets(' 82,5 kg × 8 @ 1,5 ', 'weight')).toEqual([{ weightKg: 82.5, reps: 8, rir: 1.5 }])
    expect(sets('180X8;', 'weight')).toEqual([{ weightKg: 180, reps: 8 }])
    expect(sets('50 m 1:05', 'distance')).toEqual([{ distanceM: 50, seconds: 65 }])
  })

  it('rechnet RPE in RIR um', () => {
    expect(sets('180x8@8', 'weight', 'RPE')[0].rir).toBe(2)
    expect(sets('180x8@8,5', 'weight', 'RPE')[0].rir).toBe(1.5)
  })

  it('passt Werte an die Messart an', () => {
    expect(sets('20s@2', 'skill')).toEqual([{ seconds: 20, rir: 2 }])
    expect(sets('5', 'plyo')).toEqual([{ contacts: 5 }])
    expect(sets('60s', 'time')).toEqual([{ seconds: 60 }])
  })

  it('lehnt Unklares ab statt zu raten', () => {
    fails('', 'weight')
    fails('abc', 'weight')
    fails('8@1', 'weight')
    fails('20x8@2', 'bodyweight')
    fails('180x0', 'weight')
    fails('180x8@11', 'weight')
    fails('180x8, 180x7', 'weight')
    fails('180x8@2; quatsch', 'weight')
    fails('50m 60m', 'distance')
    fails('50m', 'isometric')
  })
})
