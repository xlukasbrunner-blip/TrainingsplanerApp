import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSettings } from '../db/db'
import { DEFAULT_SETTINGS } from '../db/defaults'
import type { Exercise } from '../db/types'

export const useSettings = () => useLiveQuery(getSettings) ?? DEFAULT_SETTINGS

/** Alle Übungen inkl. gelöschter (alte Trainings zeigen deren Namen weiter an). undefined = lädt noch. */
export function useExerciseMap(): Map<string, Exercise> | undefined {
  return useLiveQuery(async () => new Map((await db.exercises.toArray()).map((e) => [e.id, e])))
}

const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order

/** Freie Vorlagen, ohne die Tage der Mesozyklen */
export const useDays = () =>
  useLiveQuery(async () => (await db.dayTemplates.toArray()).filter((d) => !d.deleted && !d.mesoId).sort(byOrder))

export const useMesoDays = (mesoId?: string) =>
  useLiveQuery(async () => (await db.dayTemplates.toArray()).filter((d) => !d.deleted && d.mesoId === mesoId).sort(byOrder), [mesoId])

export const useMesos = () =>
  useLiveQuery(async () => (await db.mesocycles.toArray()).filter((m) => !m.deleted).sort(byOrder))

export const useMacros = () =>
  useLiveQuery(async () => (await db.macrocycles.toArray()).filter((m) => !m.deleted).sort((a, b) => a.startDate.localeCompare(b.startDate)))

/** null = kein Training läuft, undefined = lädt noch */
export const useActiveSession = () =>
  useLiveQuery(async () => (await db.sessions.orderBy('startedAt').reverse().filter((s) => !s.deleted && !s.endedAt).first()) ?? null)
