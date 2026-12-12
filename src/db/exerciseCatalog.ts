import { db, getSettings, newId, now } from './db'
import { DEFAULT_PROGRESSION } from './defaults'
import type { Exercise, MeasureType, MuscleFactors } from './types'

type Extra = Partial<Pick<Exercise, 'measureType' | 'unilateral' | 'defaultRestSec' | 'roundingStepKg' | 'isMainLiftForWarmup' | 'muscleFactors'>>
export interface CatalogItem extends Extra { name: string; pattern: string }

/** Mehrere Übungen mit gleichen Eigenschaften. Ohne eigene Faktoren gelten die Standardfaktoren des Musters. */
const group = (pattern: string, extra: Extra, ...names: string[]): CatalogItem[] => names.map((name) => ({ name, pattern, ...extra }))

const MAIN = { isMainLiftForWarmup: true, defaultRestSec: 180 }
const KH = { roundingStepKg: 1 }
const MACHINE = { roundingStepKg: 5 }
const BODY = { measureType: 'bodyweight' as MeasureType }
const HOLD = { measureType: 'isometric' as MeasureType, defaultRestSec: 90 }
const ISO = { defaultRestSec: 90 }
const only = (muscleFactors: MuscleFactors) => ({ ...ISO, muscleFactors })

const SQUAT = 'Kniedominant (Squat)'
const HINGE = 'Hüftdominant (Hinge)'
const LUNGE = 'Einbeinig/Lunge'
const BENCH = 'Horizontales Drücken'
const PRESS = 'Vertikales Drücken'
const PULL = 'Vertikaler Zug'
const ROW = 'Horizontaler Zug'
const ARMS = 'Arm-Isolation'
const SHOULDER = 'Schulter-Isolation'

export const EXERCISE_CATALOG: CatalogItem[] = [
  ...group(SQUAT, MAIN,
    'Kniebeuge (Wettkampfstil)', 'Highbar Squat', 'Lowbar Squat', 'Front Squat', 'Safety Bar Squat', 'Belt Squat',
    'Highbar Paused Squat', 'Highbar Tempo Paused Squat', 'Safety Bar Paused Squat', 'Safety Bar Tempo Paused Squat',
    'Paused Squat (unter parallel)', 'Paused Squat (über parallel)', 'Tempo Squat (3:1:0)', 'Pin Squat'),
  ...group(SQUAT, { ...MACHINE, defaultRestSec: 150 }, 'Beinpresse', 'Hack Squat'),
  ...group(SQUAT, { ...MACHINE, ...only({ Quadrizeps: 1 }) }, 'Beinstrecker'),
  ...group(SQUAT, { ...MACHINE, ...only({ Adduktoren: 1 }) }, 'Adduktoren (Maschine)'),

  ...group(LUNGE, { ...KH, unilateral: true }, 'Bulgarian Split Squat', 'FFE Split Squat', 'Walking Lunges (erhöht)'),

  ...group(HINGE, MAIN,
    'Deadlift', 'Sumo Deadlift', 'Trapbar Deadlift', 'Block Pull', 'Paused Deadlift', 'Deficit Deadlift', 'Tempo Deadlift',
    'RDL', 'Stiff Legged Deadlift', 'Good Morning'),
  ...group(HINGE, { ...KH, unilateral: true }, 'B-Stance RDL (KH)', 'Single Leg RDL'),
  ...group(HINGE, { isMainLiftForWarmup: true, defaultRestSec: 150, muscleFactors: { Gesäß: 1, Hamstrings: 0.5, Quadrizeps: 0.3, Core: 0.2 } }, 'Hip Thrust', 'Glute Bridge'),
  ...group(HINGE, { ...BODY, muscleFactors: { Gesäß: 1, Hamstrings: 1, 'unterer Rücken': 0.7 } }, 'Back Raise / Hyperextension'),
  ...group(HINGE, { ...MACHINE, muscleFactors: { Gesäß: 1, Hamstrings: 0.7, 'unterer Rücken': 0.5 } }, 'Reverse Hyperextension'),
  ...group(HINGE, { ...MACHINE, ...only({ Gesäß: 1 }) }, 'Abduktoren (Maschine)'),

  ...group('Knieflexion', { ...MACHINE, ...ISO }, 'Leg Curls liegend', 'Leg Curls sitzend'),
  ...group('Knieflexion', BODY, 'Nordic Curls', 'GHR'),
  ...group('Waden', ISO, 'Wadenheben'),

  ...group(BENCH, MAIN,
    'Bankdrücken (Wettkampfstil)', 'Bankdrücken (Touch & Go)', 'Bankdrücken (eng)', 'Bankdrücken (breit)',
    'Bankdrücken (Larsen, eng)', 'Bankdrücken (Füße hoch)', 'Bankdrücken (lange Pause)', 'Bankdrücken (Tempo)',
    'Spoto Press', 'Pin Press', 'Schrägbank'),
  ...group(BENCH, { ...KH, defaultRestSec: 150 }, 'KH-Bankdrücken', 'KH-Schrägbankdrücken'),
  ...group(BENCH, MACHINE, 'Brustpresse'),
  ...group(BENCH, { ...MACHINE, ...only({ Brust: 1, 'vordere Schulter': 0.3 }) }, 'Butterfly'),
  ...group(BENCH, { ...MACHINE, ...only({ Brust: 1, 'vordere Schulter': 0.3 }), unilateral: true }, 'Butterfly einarmig'),
  ...group(BENCH, BODY, 'Dip', 'Deficit Push Up'),
  ...group('Plyo/Sprung', { measureType: 'plyo', muscleFactors: { Brust: 1, Trizeps: 0.7, 'vordere Schulter': 0.5 } }, 'Deficit Push Up Jumps'),

  ...group(PRESS, MAIN, 'Military Press', 'Military Press sitzend', 'Push Press'),
  ...group(PRESS, { ...MAIN, muscleFactors: { 'vordere Schulter': 1, Quadrizeps: 0.5, Gesäß: 0.5, Trizeps: 0.5, 'oberer Rücken/Trapez': 0.5, Hamstrings: 0.3, Core: 0.5 } }, 'Clean and Jerk'),
  ...group(PRESS, { ...KH, defaultRestSec: 150 }, 'KH-Schulterdrücken sitzend'),
  ...group(PRESS, MACHINE, 'Schulterpresse (Maschine)'),

  ...group(PULL, { ...BODY, defaultRestSec: 150 }, 'Klimmzüge'),
  ...group(PULL, MACHINE, 'Latzug (eng)', 'Latzug (mittel)', 'Latzug (weit)'),
  ...group(ROW, {}, 'Langhantelrudern', 'Seal Row'),
  ...group(ROW, MACHINE, 'Rudern (eng)', 'Rudern (mittel)', 'Rudern mit Brustauflage'),
  ...group(ROW, { ...KH, unilateral: true }, 'KH-Rudern'),

  ...group(ARMS, { ...KH, ...only({ Bizeps: 1 }) }, 'KH-Curls'),
  ...group(ARMS, { ...KH, ...only({ Bizeps: 1 }), unilateral: true }, 'Concentration Curls'),
  ...group(ARMS, only({ Bizeps: 1 }), 'LH-Curls', 'Scott-Curls', 'Kabel-Curls'),
  ...group(ARMS, only({ Trizeps: 1 }), 'Skullcrushers', 'Trizeps-Pushdowns', 'Trizeps-Extensions'),
  ...group(ARMS, only({ Unterarm: 1 }), 'Unterarm-Curls (LH)'),
  ...group(ARMS, { ...KH, ...only({ Unterarm: 1 }) }, 'Unterarm-Curls (KH)'),
  ...group(ARMS, { ...HOLD, muscleFactors: { Unterarm: 1 } }, 'Dead Hang'),

  ...group(SHOULDER, { ...KH, ...only({ 'seitliche Schulter': 1 }) }, 'Seitheben (KH)'),
  ...group(SHOULDER, only({ 'seitliche Schulter': 1, 'oberer Rücken/Trapez': 0.5 }), 'Upright Row'),
  ...group(SHOULDER, only({ 'hintere Schulter': 1, 'oberer Rücken/Trapez': 0.5 }), 'Facepulls mit Außenrotation'),
  ...group(SHOULDER, { ...KH, ...only({ 'hintere Schulter': 1, 'oberer Rücken/Trapez': 0.3 }) }, 'Reverse Flys'),
  ...group(SHOULDER, { ...BODY, ...only({ 'hintere Schulter': 0.5, 'oberer Rücken/Trapez': 1 }) }, 'Prone Y', 'Prone T'),
  ...group(SHOULDER, only({ 'oberer Rücken/Trapez': 1, Unterarm: 0.3 }), 'Shrugs'),

  ...group('Core', { ...BODY, ...ISO }, 'Hanging Leg Raises', 'Sit Ups', 'Crunches', 'Ab Wheel', 'Deadbugs gegen Bänder'),
  ...group('Core', HOLD, 'Plank'),
  ...group('Core', { ...HOLD, unilateral: true }, 'Side Plank'),
  ...group('Core', { ...HOLD, muscleFactors: { Core: 1, 'unterer Rücken': 0.5, Gesäß: 0.5 } }, 'Reverse Hyperextension Hold'),

  ...group('Sled/Carry', { measureType: 'distance', muscleFactors: { Unterarm: 1, Core: 0.8, 'oberer Rücken/Trapez': 0.5 } }, 'Farmers Walk'),
]

const key = (name: string) => name.trim().toLowerCase()

/** Alles aus der Liste, was es unter diesem Namen noch nicht gibt */
export function missingFrom(exercises: Exercise[]): CatalogItem[] {
  const known = new Set(exercises.filter((e) => !e.deleted).map((e) => key(e.name)))
  return EXERCISE_CATALOG.filter((item) => !known.has(key(item.name)))
}

export function toExercise(item: CatalogItem, patternFactors: Record<string, MuscleFactors>): Exercise {
  const measureType = item.measureType ?? 'weight'
  return {
    id: newId(), unilateral: false, defaultRestSec: 120, roundingStepKg: 2.5, isMainLiftForWarmup: false,
    skillLevels: [], notes: '', updatedAt: now(), deleted: false, ...item, measureType,
    defaultProgression: DEFAULT_PROGRESSION[measureType],
    muscleFactors: { ...(item.muscleFactors ?? patternFactors[item.pattern]) },
  }
}

/** Legt die gewählten Übungen an. Vorhandene bleiben unverändert. */
export async function addFromCatalog(names: Set<string>) {
  const { patternDefaultFactors } = await getSettings()
  await db.transaction('rw', db.exercises, async () => {
    const items = missingFrom(await db.exercises.toArray()).filter((item) => names.has(item.name))
    await db.exercises.bulkAdd(items.map((item) => toExercise(item, patternDefaultFactors)))
  })
}
