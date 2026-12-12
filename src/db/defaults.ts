import type { MeasureType, MuscleFactors, Progression, Settings } from './types'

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

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  updatedAt: '1970-01-01T00:00:00.000Z',
  barWeightKg: 20,
  atMeans: 'RIR',
  vibrateOnly: false,
  theme: 'system',
  patternDefaultFactors: DEFAULT_PATTERN_FACTORS,
}
