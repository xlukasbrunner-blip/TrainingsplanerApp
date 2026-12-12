import { relabel } from '../logic/slots'
import { db, newId, now } from './db'
import { DEFAULT_PATTERN_FACTORS, DEFAULT_PROGRESSION } from './defaults'
import type { Exercise, Slot } from './types'

type Item = {
  exercise: Pick<Exercise, 'name' | 'measureType' | 'pattern'> & Partial<Exercise>
  slot: Partial<Slot> & { group: string; sets: number; restSec: number }
}

/** Beispieltag B2 aus Anhang B. Pausen und fehlende Angaben sind Vorschläge. */
const B2: Item[] = [
  {
    exercise: { name: 'HS gegen Wand', measureType: 'skill', pattern: 'Skill', skillLevels: ['gegen Wand', 'frei'] },
    slot: { group: 'A', sets: 4, unit: 'seconds', seconds: 20, secondsMax: 30, targetRir: 1, targetRirMax: 3, restSec: 90 },
  },
  {
    exercise: { name: 'Hip Thrust', measureType: 'weight', pattern: 'Hüftdominant (Hinge)', isMainLiftForWarmup: true },
    slot: { group: 'A', sets: 3, repsMin: 8, repsMax: 10, targetRir: 2, restSec: 150, role: 'main' },
  },
  {
    exercise: { name: 'Military Press', measureType: 'weight', pattern: 'Vertikales Drücken', isMainLiftForWarmup: true },
    slot: { group: 'B', sets: 3, repsMin: 8, repsMax: 8, targetRir: 0, targetRirMax: 1, restSec: 150, role: 'main' },
  },
  {
    exercise: { name: 'Leg Curls liegend', measureType: 'weight', pattern: 'Knieflexion' },
    slot: { group: 'B', sets: 3, repsMin: 10, repsMax: 12, targetRir: 2, restSec: 120 },
  },
  {
    exercise: { name: 'Dip', measureType: 'bodyweight', pattern: 'Horizontales Drücken' },
    slot: { group: 'C', sets: 3, repsMin: 10, repsMax: 10, targetRir: 1, restSec: 150 },
  },
  {
    exercise: { name: 'Dehnen dynamisch', measureType: 'time', pattern: 'Mobility/Dehnung' },
    slot: { group: 'C', sets: 3, seconds: 30, restSec: 0 },
  },
  {
    exercise: { name: 'Schrägbank', measureType: 'weight', pattern: 'Horizontales Drücken', isMainLiftForWarmup: true },
    slot: { group: 'D', sets: 3, repsMin: 8, repsMax: 12, targetRir: 0, targetRirMax: 1, restSec: 150 },
  },
  {
    exercise: { name: 'Triceps KZ', measureType: 'weight', pattern: 'Arm-Isolation', muscleFactors: { Trizeps: 1 } },
    slot: { group: 'E', sets: 3, repsMin: 10, repsMax: 15, targetRir: 0, targetRirMax: 1, restSec: 90 },
  },
  {
    exercise: { name: 'Seitheben KZ', measureType: 'weight', pattern: 'Schulter-Isolation', muscleFactors: { 'seitliche Schulter': 1 } },
    slot: { group: 'E', sets: 3, repsMin: 10, repsMax: 15, targetRir: 0, targetRirMax: 1, restSec: 90 },
  },
  {
    exercise: { name: 'Bauch L-Sit', measureType: 'isometric', pattern: 'Core' },
    slot: { group: 'F', sets: 3, seconds: 20, restSec: 90 },
  },
]

/** Legt Tag B2 an. Übungen mit gleichem Namen werden wiederverwendet. */
export async function loadSampleDay(): Promise<string> {
  return db.transaction('rw', db.exercises, db.dayTemplates, async () => {
    const known = new Map((await db.exercises.toArray()).filter((e) => !e.deleted).map((e) => [e.name.toLowerCase(), e.id]))
    const slots: Slot[] = []
    for (const { exercise, slot } of B2) {
      let exerciseId = known.get(exercise.name.toLowerCase())
      if (!exerciseId) {
        exerciseId = newId()
        await db.exercises.add({
          id: exerciseId, unilateral: false, defaultRestSec: slot.restSec, roundingStepKg: 2.5,
          defaultProgression: DEFAULT_PROGRESSION[exercise.measureType], isMainLiftForWarmup: false,
          muscleFactors: { ...DEFAULT_PATTERN_FACTORS[exercise.pattern] },
          skillLevels: [], notes: '', updatedAt: now(), deleted: false, ...exercise,
        })
      }
      slots.push({ id: newId(), exerciseId, role: 'assist', groupOrder: 1, pairRestMode: 'afterEach', notes: '', ...slot })
    }
    const id = newId()
    await db.dayTemplates.add({
      id, name: 'B2 – Push Oberkörper + Pull Unterkörper', order: await db.dayTemplates.count(),
      slots: relabel(slots), updatedAt: now(), deleted: false,
    })
    return id
  })
}
