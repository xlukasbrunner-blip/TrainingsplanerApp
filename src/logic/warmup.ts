import type { Exercise, Muscle, Slot, WarmupSchemes, WarmupStep } from '../db/types'
import { roundTo } from './e1rm'

const mainMuscles = (ex: Exercise): Muscle[] => {
  const entries = Object.entries(ex.muscleFactors) as [Muscle, number][]
  const top = Math.max(0, ...entries.map(([, f]) => f))
  return top > 0 ? entries.filter(([, f]) => f === top).map(([m]) => m) : []
}

/** Aufwärmsätze nach Abschnitt 9. Nur für Übungen mit Gewicht. */
export function suggestWarmup(opts: {
  slot: Slot
  exercise: Exercise
  firstWorkKg?: number
  /** Übungen, die heute vorher dran sind */
  earlier: Exercise[]
  schemes: WarmupSchemes
  barKg: number
}): { weightKg?: number; reps: number }[] {
  const { slot, exercise, firstWorkKg, earlier, schemes, barKg } = opts
  if (exercise.measureType !== 'weight') return []
  const isMain = slot.role === 'main' || exercise.isMainLiftForWarmup
  let steps: WarmupStep[]
  if (isMain) steps = (slot.repsMin ?? 99) <= 5 ? schemes.heavy : schemes.moderate
  else {
    const alreadyLoaded = mainMuscles(exercise).every((m) => earlier.some((e) => (e.muscleFactors[m] ?? 0) >= 0.5))
    steps = alreadyLoaded ? [] : schemes.assist
  }
  // Noch kein Arbeitsgewicht bekannt: Wiederholungen vorschlagen, Gewicht offen lassen
  if (!firstWorkKg) return isMain ? steps.map(({ reps }) => ({ reps })) : []

  const result: { weightKg: number; reps: number }[] = []
  for (const { percent, reps } of steps) {
    let weightKg = roundTo((firstWorkKg * percent) / 100, exercise.roundingStepKg)
    // Die leere Stange gibt es nur bei Langhantel-Hauptübungen
    if (exercise.isMainLiftForWarmup) weightKg = Math.max(barKg, weightKg)
    const isNew = weightKg > (result[result.length - 1]?.weightKg ?? 0)
    if (isNew && weightKg < firstWorkKg) result.push({ weightKg, reps })
  }
  return result
}

export const formatWarmup = (steps: WarmupStep[]) => steps.map((s) => `${s.percent}x${s.reps}`).join('; ')

/** Liest "50x5; 75x3" (Prozent × Wdh). Leer = kein Aufwärmen, undefined = nicht lesbar. */
export function parseWarmup(text: string): WarmupStep[] | undefined {
  const steps: WarmupStep[] = []
  for (const part of text.split(';').map((p) => p.trim()).filter(Boolean)) {
    const match = /^(\d{1,3})\s*%?\s*[x×*]\s*(\d{1,2})$/i.exec(part)
    if (!match || Number(match[1]) >= 100 || Number(match[1]) === 0 || Number(match[2]) === 0) return undefined
    steps.push({ percent: Number(match[1]), reps: Number(match[2]) })
  }
  return steps
}
