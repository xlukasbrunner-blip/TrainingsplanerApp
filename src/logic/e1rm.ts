import type { Exercise, SetEntry, SetValues } from '../db/types'
import { percentOf1rm } from './rirTable'

/** Bewegte Last eines Satzes. Körpergewichtsübungen brauchen das Körpergewicht aus den Einstellungen. */
export function loadOf(v: SetValues, exercise: Exercise, bodyweightKg?: number): number | undefined {
  if (exercise.measureType === 'weight') return v.weightKg
  if (exercise.measureType === 'bodyweight' && bodyweightKg) return bodyweightKg + (v.addedWeightKg ?? 0)
  return undefined
}

/** e1RM = Last / Prozent(Wdh, RIR); undefined außerhalb der Tabelle oder ohne RIR. */
export function setE1rm(v: SetValues, exercise: Exercise, bodyweightKg?: number): number | undefined {
  const load = loadOf(v, exercise, bodyweightKg)
  const percent = percentOf1rm(v.reps, v.rir)
  return load && percent ? load / percent : undefined
}

/** Bester Satz der Einheit. Bei einseitigen Übungen zählt die schwächere Seite. */
export function sessionE1rm(entries: SetEntry[], exercise: Exercise, bodyweightKg?: number): number | undefined {
  const best = new Map<string, number>()
  for (const e of entries) {
    const value = setE1rm(e, exercise, bodyweightKg)
    const side = e.side ?? ''
    if (value !== undefined) best.set(side, Math.max(value, best.get(side) ?? 0))
  }
  return best.size ? Math.min(...best.values()) : undefined
}

/**
 * Aktuelles e1RM aus allen Einheiten (älteste zuerst).
 * Ausreißer werden gedämpft: höchstens ±maxChange (0,05 = 5 %) pro Einheit.
 */
export function currentE1rm(sessions: SetEntry[][], exercise: Exercise, bodyweightKg?: number, maxChange = 0.05): number | undefined {
  let current: number | undefined
  for (const entries of sessions) {
    const value = sessionE1rm(entries, exercise, bodyweightKg)
    if (value === undefined) continue
    current = current === undefined
      ? value
      : Math.min(current * (1 + maxChange), Math.max(current * (1 - maxChange), value))
  }
  return current
}

export const roundTo = (value: number, step: number) => Math.round(Math.round(value / step) * step * 1000) / 1000
