export const MUSCLES = [
  'Brust', 'vordere Schulter', 'seitliche Schulter', 'hintere Schulter', 'Trizeps', 'Bizeps',
  'Unterarm', 'Lat', 'oberer Rücken/Trapez', 'unterer Rücken', 'Core', 'Gesäß', 'Quadrizeps',
  'Hamstrings', 'Adduktoren', 'Waden',
] as const
export type Muscle = (typeof MUSCLES)[number]
export type MuscleFactors = Partial<Record<Muscle, number>>

export const MEASURE_TYPES = {
  weight: 'Gewicht',
  bodyweight: 'Körpergewicht',
  isometric: 'Isometrie/Halten',
  skill: 'Skill',
  plyo: 'Plyo',
  distance: 'Strecke',
  time: 'Nur Zeit',
} as const
export type MeasureType = keyof typeof MEASURE_TYPES

export const PROGRESSIONS = {
  load: 'Lastprogression',
  rir: 'RIR-Progression',
  double: 'Double Progression',
  volume: 'Volumenprogression',
  time: 'Zeitprogression',
  level: 'Stufenprogression',
  plyo: 'Plyo-Progression',
  none: 'Keine (nur protokollieren)',
} as const
export type Progression = keyof typeof PROGRESSIONS

export type Role = 'main' | 'assist'
export type Side = 'L' | 'R'
export type PairRestMode = 'afterEach' | 'afterRound'

/** Gilt für jeden Datensatz. Gelöschtes wird nur markiert (wichtig für den Sync in Phase 4). */
export interface BaseRecord {
  id: string
  updatedAt: string
  deleted: boolean
}

export interface Exercise extends BaseRecord {
  name: string
  measureType: MeasureType
  pattern: string
  muscleFactors: MuscleFactors
  unilateral: boolean
  defaultRestSec: number
  defaultProgression: Progression
  roundingStepKg: number
  isMainLiftForWarmup: boolean
  skillLevels: string[]
  notes: string
}

export interface Slot {
  id: string
  exerciseId: string
  role: Role
  /** Paar-Kennung: Buchstabe + Nummer, z. B. A1/A2 */
  group: string
  groupOrder: number
  sets: number
  /** Nur bei Skills: Sekunden oder Wiederholungen */
  unit?: 'seconds' | 'reps'
  repsMin?: number
  repsMax?: number
  seconds?: number
  secondsMax?: number
  distanceM?: number
  targetRir?: number
  targetRirMax?: number
  progression?: Progression
  restSec: number
  pairRestMode: PairRestMode
  notes: string
}

export interface DayTemplate extends BaseRecord {
  name: string
  order: number
  slots: Slot[]
  mesoId?: string
}

export interface Session extends BaseRecord {
  dayTemplateId: string
  name: string
  /** Kopie des Plans beim Start: spätere Änderungen an der Vorlage ändern alte Trainings nicht. */
  slots: Slot[]
  startedAt: string
  endedAt?: string
  notes: string
  exerciseNotes: Record<string, string>
  /** Zusätzliche (+) oder weggelassene (−) Arbeitssätze je Slot */
  extraSets: Record<string, number>
  /** Anzahl Aufwärmsätze je Slot */
  warmupSets: Record<string, number>
  mesoId?: string
  microIndex?: number
}

/** Die Werte eines Satzes; welche davon benutzt werden, bestimmt die Messart. */
export interface SetValues {
  weightKg?: number
  addedWeightKg?: number
  reps?: number
  seconds?: number
  distanceM?: number
  contacts?: number
  heightCm?: number
  skillLevel?: string
  rir?: number
}

export interface SetEntry extends BaseRecord, SetValues {
  sessionId: string
  slotId: string
  exerciseId: string
  role: Role
  /** Position des Satzes ab 0. Links und rechts desselben Satzes haben denselben Index. */
  setIndex: number
  isWarmup: boolean
  side?: Side
  completedAt: string
}

export interface Settings {
  id: 'settings'
  updatedAt: string
  bodyweightKg?: number
  barWeightKg: number
  atMeans: 'RIR' | 'RPE'
  vibrateOnly: boolean
  theme: 'system' | 'light' | 'dark'
  patternDefaultFactors: Record<string, MuscleFactors>
}
