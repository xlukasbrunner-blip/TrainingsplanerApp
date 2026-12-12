import { describe, expect, it } from 'vitest'
import { DEFAULT_PATTERN_FACTORS } from './defaults'
import { EXERCISE_CATALOG, missingFrom, toExercise } from './exerciseCatalog'

const all = EXERCISE_CATALOG.map((item) => toExercise(item, DEFAULT_PATTERN_FACTORS))

describe('Übungsliste', () => {
  it('hat keine doppelten Namen und nur bekannte Muster', () => {
    expect(new Set(all.map((e) => e.name.toLowerCase())).size).toBe(all.length)
    expect(all.filter((e) => !(e.pattern in DEFAULT_PATTERN_FACTORS))).toEqual([])
  })
  it('gibt jeder Übung einen Hauptmuskel und Faktoren zwischen 0 und 1', () => {
    for (const e of all) {
      const factors = Object.values(e.muscleFactors)
      expect(Math.max(...factors), e.name).toBe(1)
      expect(Math.min(...factors), e.name).toBeGreaterThan(0)
    }
  })
  it('bietet vorhandene Übungen nicht noch einmal an, gelöschte schon', () => {
    const dip = all.find((e) => e.name === 'Dip')!
    const offers = (e: typeof dip) => missingFrom([e]).some((item) => item.name === 'Dip')
    expect(offers({ ...dip, name: ' dip ' })).toBe(false)
    expect(offers({ ...dip, deleted: true })).toBe(true)
  })
  it('nutzt die eigenen Standardfaktoren aus den Einstellungen', () => {
    const item = EXERCISE_CATALOG.find((e) => e.name === 'Klimmzüge')!
    expect(toExercise(item, { 'Vertikaler Zug': { Lat: 0.9 } }).muscleFactors).toEqual({ Lat: 0.9 })
  })
})
