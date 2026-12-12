import type { DayTemplate, Exercise, Goal, GoalPreset, Level, Mesocycle, MicroKind, Muscle, Session, Slot } from '../db/types'
import { schemeOf } from './progression'
import { fieldsFor } from './sets'

export interface Micro {
  index: number
  kind: MicroKind
  /** Nummer im Aufbau ab 0 */
  build: number
  label: string
}

type Shape = Pick<Mesocycle, 'numBuildMicros' | 'hasIntroMicro' | 'hasDeloadMicro'>

/** Intro → Aufbau 1 … n → Deload */
export function microsOf(meso: Shape): Micro[] {
  const list: Omit<Micro, 'index'>[] = []
  if (meso.hasIntroMicro) list.push({ kind: 'intro', build: 0, label: 'Intro' })
  for (let b = 0; b < meso.numBuildMicros; b++) list.push({ kind: 'build', build: b, label: `Aufbau ${b + 1} von ${meso.numBuildMicros}` })
  if (meso.hasDeloadMicro) list.push({ kind: 'deload', build: meso.numBuildMicros - 1, label: 'Deload' })
  return list.map((m, index) => ({ ...m, index }))
}

/** Ziel-RIR fällt gleichmäßig, z. B. 3 → 2 → 2 → 1, und endet im Bereich des Ziels. */
export function defaultRirPlan(preset: GoalPreset, count: number): number[] {
  const [low, high] = preset.rir
  const start = Math.min(3, (high ?? low) + 1)
  const end = Math.min(start, Math.max(1, low))
  return Array.from({ length: count }, (_, i) => (count === 1 ? end : Math.round(start - ((start - end) * i) / (count - 1))))
}

type Presets = Record<Goal, Record<Level, GoalPreset>>
type ExerciseMap = Map<string, Exercise>

/**
 * Volumenprogression: +1 Satz je Aufbau-Mikrozyklus,
 * aber nur, solange kein hauptsächlich trainierter Muskel über die Obergrenze des Ziels käme.
 */
export function volumeBonus(meso: Mesocycle, days: DayTemplate[], exercises: ExerciseMap, presets: Presets, build: number): Map<string, number> {
  const max = presets[meso.goal][meso.level].sets[1] ?? Infinity
  const slots = days.flatMap((d) => d.slots).filter((s) => exercises.has(s.exerciseId))
  const bonus = new Map<string, number>()
  const total = new Map<Muscle, number>()
  const factors = (s: Slot) => Object.entries(exercises.get(s.exerciseId)!.muscleFactors) as [Muscle, number][]
  for (const s of slots) for (const [m, f] of factors(s)) total.set(m, (total.get(m) ?? 0) + s.sets * f)

  for (let step = 0; step < build; step++) {
    for (const s of slots) {
      if (schemeOf(s, exercises.get(s.exerciseId)!, meso.defaultProgression) !== 'volume') continue
      if (factors(s).some(([m, f]) => f >= 0.5 && (total.get(m) ?? 0) + f > max)) continue
      for (const [m, f] of factors(s)) total.set(m, (total.get(m) ?? 0) + f)
      bonus.set(s.id, (bonus.get(s.id) ?? 0) + 1)
    }
  }
  return bonus
}

/** Soll eines Slots in einem bestimmten Mikrozyklus. Das Schema wird dabei fest eingetragen. */
export function planSlot(meso: Mesocycle, slot: Slot, exercise: Exercise, micro: Micro, presets: Presets, bonus = 0): Slot {
  const progression = schemeOf(slot, exercise, meso.defaultProgression)
  const planned: Slot = { ...slot, progression }
  const usesRir = fieldsFor(exercise.measureType, slot.unit).some((f) => f.key === 'rir')

  if (micro.kind === 'intro') {
    planned.sets = Math.max(1, Math.round((slot.sets * 2) / 3))
    if (usesRir && (slot.targetRir !== undefined || progression === 'rir')) Object.assign(planned, { targetRir: 3, targetRirMax: 4 })
    return planned
  }
  planned.sets = slot.sets + bonus
  if (progression === 'rir') {
    const plan = slot.goal && slot.goal !== meso.goal
      ? defaultRirPlan(presets[slot.goal][meso.level], meso.numBuildMicros)
      : meso.rirPlan
    planned.targetRir = plan[micro.build] ?? plan[plan.length - 1] ?? slot.targetRir
    planned.targetRirMax = undefined
  }
  if (micro.kind === 'deload') {
    planned.sets = Math.max(1, Math.round(planned.sets * 0.55))
    if (planned.targetRir !== undefined) planned.targetRir = Math.min(6, planned.targetRir + 2)
    if (planned.targetRirMax !== undefined) planned.targetRirMax = Math.min(6, planned.targetRirMax + 2)
  }
  return planned
}

/** Alle Tage mit dem Soll eines Mikrozyklus. */
export function planDays(meso: Mesocycle, days: DayTemplate[], exercises: ExerciseMap, presets: Presets, micro: Micro): DayTemplate[] {
  const bonus = micro.kind === 'intro' ? new Map<string, number>() : volumeBonus(meso, days, exercises, presets, micro.build)
  return days.map((d) => ({
    ...d,
    slots: d.slots.map((s) => {
      const ex = exercises.get(s.exerciseId)
      return ex ? planSlot(meso, s, ex, micro, presets, bonus.get(s.id)) : s
    }),
  }))
}

export const skipKey = (microIndex: number, dayId: string) => `${microIndex}|${dayId}`

export interface Progress {
  /** undefined = alle Mikrozyklen geschafft */
  micro?: Micro
  openDays: DayTemplate[]
  doneDays: number
}

/**
 * Wo stehe ich? Der jüngste begonnene Mikrozyklus zählt. Sind alle Tage erledigt oder übersprungen, kommt der nächste.
 * So öffnen nachträglich ergänzte Tage keine alten Mikrozyklen wieder.
 */
export function progressOf(meso: Mesocycle, days: DayTemplate[], sessions: Session[]): Progress {
  const closed = new Set(meso.skippedDays)
  for (const s of sessions) {
    if (!s.deleted && s.endedAt && s.mesoId === meso.id && s.microIndex !== undefined) closed.add(skipKey(s.microIndex, s.dayTemplateId))
  }
  const micros = microsOf(meso)
  let index = Math.max(0, ...[...closed].map((k) => Number(k.split('|')[0])))
  const openIn = (i: number) => days.filter((d) => !closed.has(skipKey(i, d.id)))
  if (days.length > 0 && openIn(index).length === 0) index++
  const openDays = micros[index] ? openIn(index) : []
  return { micro: micros[index], openDays, doneDays: micros[index] ? days.length - openDays.length : days.length }
}
