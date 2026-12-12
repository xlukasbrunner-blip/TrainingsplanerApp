import type { DayTemplate, Exercise, Goal, GoalPreset, Muscle, Range, Role, Slot } from '../db/types'
import { percentOf1rm } from './rirTable'
import { fieldsFor, formatNumber, usesSeconds } from './sets'
import { relabel } from './slots'

type ExerciseMap = Map<string, Exercise>

/** Neuer Slot mit sinnvollen Startwerten je nach Messart, Rolle und Ziel. */
export function newSlot(id: string, ex: Exercise, role: Role = 'assist', goal: Goal = 'muscle'): Slot {
  const type = ex.measureType
  const heavy: Record<Goal, [number, number]> = { muscle: [6, 8], bone: [4, 6], fascia: [3, 5], neural: [2, 3], strength: [3, 5] }
  const [repsMin, repsMax] = role === 'main' ? heavy[goal] : [8, 12]
  return {
    id, exerciseId: ex.id, role, group: 'neu', groupOrder: 1, sets: role === 'main' && goal === 'strength' ? 4 : 3,
    ...(type === 'skill' && { unit: 'seconds' as const }),
    ...(usesSeconds(type, 'seconds') ? { seconds: 20, secondsMax: 30 }
      : type === 'distance' ? { distanceM: 20 }
      : type === 'plyo' ? { repsMin: 5, repsMax: 5 }
      : { repsMin, repsMax }),
    ...(fieldsFor(type).some((f) => f.key === 'rir') && { targetRir: 2 }),
    restSec: ex.defaultRestSec, pairRestMode: 'afterEach', notes: '',
  }
}

/** Rotation: An jedem Tag ist ein anderes Muster Main, die übrigen sind Assist. Zeile = Tag, Spalte = Muster. */
export const rotationGrid = (patternCount: number, dayCount: number): Role[][] =>
  Array.from({ length: dayCount }, (_, day) =>
    Array.from({ length: patternCount }, (_, p) => (day % patternCount === p ? 'main' : 'assist')))

const ISOLATION = ['Arm-Isolation', 'Schulter-Isolation', 'Waden', 'Knieflexion']

/** Reihenfolge nach Abschnitt 10: Was Frische braucht, kommt zuerst. */
function rankOf(slot: Slot, ex?: Exercise): number {
  if (!ex) return 8
  if (ex.measureType === 'skill' || ex.pattern === 'Skill') return 1
  if (ex.measureType === 'plyo' || ex.pattern === 'Plyo/Sprung') return 2
  if (ex.measureType === 'time' || ex.pattern === 'Mobility/Dehnung') return 7
  if (ex.pattern === 'Core') return 6
  if (slot.role === 'main') return 3
  if (ex.measureType === 'isometric' || slot.goal === 'fascia' || ISOLATION.includes(ex.pattern)) return 5
  return 4
}

/** Sortiert ganze Paare; maßgeblich ist die Übung, die am frühesten drankommen sollte. */
export function sortSlots(slots: Slot[], exercises: ExerciseMap): Slot[] {
  const groups: Slot[][] = []
  slots.forEach((s, i) => {
    if (i > 0 && slots[i - 1].group === s.group) groups[groups.length - 1].push(s)
    else groups.push([s])
  })
  const rank = (g: Slot[]) => Math.min(...g.map((s) => rankOf(s, exercises.get(s.exerciseId))))
  // Eindeutige Kennungen, damit benachbarte Gruppen beim Umsortieren nicht verschmelzen
  return relabel(groups.map((g, i) => ({ g, i })).sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i)
    .flatMap(({ g, i }) => g.map((s) => ({ ...s, group: `g${i}` }))))
}

/** Geplante Sätze × Faktor je Muskel */
export function plannedVolume(slots: Slot[], exercises: ExerciseMap): Map<Muscle, number> {
  const total = new Map<Muscle, number>()
  for (const s of slots) {
    for (const [m, f] of Object.entries(exercises.get(s.exerciseId)?.muscleFactors ?? {}) as [Muscle, number][]) {
      if (f > 0) total.set(m, Math.round(((total.get(m) ?? 0) + s.sets * f) * 100) / 100)
    }
  }
  return total
}

const outside = (value: number, [low, high]: Range) => value < low || (high !== undefined && value > high)
export const formatRange = ([low, high]: Range) => (high === undefined ? `mindestens ${low}` : low === high ? `${low}` : `${low}–${high}`)

/**
 * Hinweise zum Plan, keine Sperren.
 * first = erster Aufbau-Mikrozyklus, peak = letzter (meiste Sätze).
 */
export function planHints(first: DayTemplate[], peak: DayTemplate[], exercises: ExerciseMap, presetOf: (slot?: Slot) => GoalPreset, maxPerSession: number): string[] {
  const hints: string[] = []
  const preset = presetOf()
  const list = (items: [string, number][]) => items.map(([name, n]) => `${name} ${formatNumber(n)}`).join(', ')
  const [low, high] = preset.sets
  const start = plannedVolume(first.flatMap((d) => d.slots), exercises)
  const end = plannedVolume(peak.flatMap((d) => d.slots), exercises)

  const few = [...start].filter(([, n]) => n < low)
  if (few.length) hints.push(`Unter ${low} Sätzen im ersten Aufbau-Mikrozyklus: ${list(few)}.`)
  const many = [...end].filter(([, n]) => high !== undefined && n > high)
  if (many.length) hints.push(`Über ${high} Sätzen im letzten Aufbau-Mikrozyklus: ${list(many)}.`)

  const frequency = new Map<string, number>()
  for (const d of first) {
    for (const p of new Set(d.slots.map((s) => exercises.get(s.exerciseId)?.pattern))) {
      if (p && p !== 'Mobility/Dehnung' && p !== 'Core') frequency.set(p, (frequency.get(p) ?? 0) + 1)
    }
  }
  const odd = [...frequency].filter(([, n]) => outside(n, preset.frequency))
  if (odd.length) hints.push(`Tage pro Muster, Ziel ${formatRange(preset.frequency)}: ${list(odd)}.`)

  for (const d of peak) {
    const heavy = [...plannedVolume(d.slots, exercises)].filter(([, n]) => n > maxPerSession)
    if (heavy.length) hints.push(`${d.name}: über ${maxPerSession} Sätze in einer Einheit für ${list(heavy)}.`)
  }

  for (const d of peak) {
    for (const s of d.slots) {
      const ex = exercises.get(s.exerciseId)
      const type = ex?.measureType
      if (!ex || s.role !== 'main' || (type !== 'weight' && type !== 'bodyweight')) continue
      const percent = percentOf1rm(s.repsMin, s.targetRir)
      const { intensity } = presetOf(s)
      if (percent !== undefined && outside(Math.round(percent * 100), intensity)) {
        hints.push(`${d.name}, ${ex.name}: ${s.repsMin} Wdh bei RIR ${formatNumber(s.targetRir!)} sind etwa ${Math.round(percent * 100)} % deiner Maximalkraft, Ziel ${formatRange(intensity)} %.`)
      }
    }
  }
  return hints
}
