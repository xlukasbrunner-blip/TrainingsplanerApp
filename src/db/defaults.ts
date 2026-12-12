import type { Goal, GoalPreset, Level, MeasureType, MuscleFactors, Progression, Settings, WarmupSchemes } from './types'

/** Standardfaktoren aus Abschnitt 5. In den Einstellungen änderbar und erweiterbar. */
export const DEFAULT_PATTERN_FACTORS: Record<string, MuscleFactors> = {
  'Vertikaler Zug': { Lat: 1, Bizeps: 0.5, 'oberer Rücken/Trapez': 0.5, 'hintere Schulter': 0.3, Unterarm: 0.3 },
  'Horizontaler Zug': { 'oberer Rücken/Trapez': 1, Lat: 0.7, 'hintere Schulter': 0.5, Bizeps: 0.5 },
  Retroversion: { Lat: 1, Trizeps: 0.3, Brust: 0.2 },
  'Vertikales Drücken': { 'vordere Schulter': 1, 'seitliche Schulter': 0.5, Trizeps: 0.7, Core: 0.2 },
  'Horizontales Drücken': { Brust: 1, 'vordere Schulter': 0.5, Trizeps: 0.7 },
  'Kniedominant (Squat)': { Quadrizeps: 1, Gesäß: 0.7, Adduktoren: 0.5, Core: 0.3, 'unterer Rücken': 0.2 },
  'Hüftdominant (Hinge)': { Hamstrings: 1, Gesäß: 1, 'unterer Rücken': 0.7, 'oberer Rücken/Trapez': 0.3, Core: 0.3 },
  'Einbeinig/Lunge': { Quadrizeps: 1, Gesäß: 1, Adduktoren: 0.5, Core: 0.2 },
  Knieflexion: { Hamstrings: 1, Waden: 0.2 },
  Waden: { Waden: 1 },
  'Arm-Isolation': {},
  'Schulter-Isolation': {},
  Core: { Core: 1 },
  'Plyo/Sprung': {},
  Skill: {},
  'Sled/Carry': {},
  'Mobility/Dehnung': {},
}

/** Bei diesen Mustern wählt man den Zielmuskel beim Anlegen selbst. */
export const TARGET_MUSCLE_CHOICES: Record<string, (keyof MuscleFactors)[]> = {
  'Arm-Isolation': ['Bizeps', 'Trizeps'],
  'Schulter-Isolation': ['seitliche Schulter', 'hintere Schulter'],
}

export const DEFAULT_PROGRESSION: Record<MeasureType, Progression> = {
  weight: 'double',
  bodyweight: 'double',
  isometric: 'time',
  skill: 'level',
  plyo: 'plyo',
  distance: 'none',
  time: 'none',
}

const CADENCE = 'Exzentrisch kontrolliert, konzentrisch explosiv; bei leichten Lasten (über 10RM) beides kontrolliert.'

/** Zieltabelle aus Abschnitt 6. Nerval: Intensität 85–100 % von dir festgelegt. */
export const DEFAULT_GOAL_PRESETS: Record<Goal, Record<Level, GoalPreset>> = {
  muscle: {
    A: { intensity: [40, 85], sets: [9, 18], setsFloor: 4, rir: [0, 2], frequency: [2, undefined], cadence: CADENCE },
    F: { intensity: [70, 90], sets: [10, 20], setsFloor: 4, rir: [0, 2], frequency: [2, undefined], cadence: CADENCE },
  },
  bone: {
    A: { intensity: [70, 100], sets: [5, 8], setsFloor: 3, rir: [1, 1], frequency: [1, 3], cadence: CADENCE },
    F: { intensity: [80, 100], sets: [5, 15], setsFloor: 3, rir: [1, 1], frequency: [1, 3], cadence: CADENCE },
  },
  fascia: {
    A: { intensity: [70, 100], sets: [5, 8], setsFloor: 3, rir: [1, 1], frequency: [1, 3], cadence: CADENCE },
    F: { intensity: [85, 100], sets: [5, 15], setsFloor: 3, rir: [1, 1], frequency: [1, 3], cadence: CADENCE },
  },
  neural: {
    A: { intensity: [85, 100], sets: [3, 10], setsFloor: 3, rir: [0, 1], frequency: [2, 3], cadence: CADENCE },
    F: { intensity: [85, 100], sets: [3, 10], setsFloor: 3, rir: [0, 1], frequency: [2, 3], cadence: CADENCE },
  },
  strength: {
    A: { intensity: [60, 90], sets: [3, 10], setsFloor: 3, rir: [1, 3], frequency: [2, 4], cadence: 'Exzentrik so wählen, dass die Konzentrik möglichst explosiv ist.' },
    F: { intensity: [80, 100], sets: [10, 18], setsFloor: 3, rir: [1, 3], frequency: [2, 4], cadence: 'Exzentrik so wählen, dass die Konzentrik möglichst explosiv ist.' },
  },
}

/** Aufwärmsätze in % des ersten Arbeitsgewichts (Abschnitt 9) */
export const DEFAULT_WARMUP_SCHEMES: WarmupSchemes = {
  heavy: [{ percent: 50, reps: 5 }, { percent: 70, reps: 3 }, { percent: 85, reps: 2 }],
  moderate: [{ percent: 50, reps: 5 }, { percent: 75, reps: 3 }],
  assist: [{ percent: 60, reps: 6 }],
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  updatedAt: '1970-01-01T00:00:00.000Z',
  barWeightKg: 20,
  atMeans: 'RIR',
  vibrateOnly: false,
  theme: 'system',
  patternDefaultFactors: DEFAULT_PATTERN_FACTORS,
  goalPresets: DEFAULT_GOAL_PRESETS,
  warmupSchemes: DEFAULT_WARMUP_SCHEMES,
  maxE1rmChangePct: 5,
  maxSetsPerSession: 10,
}
