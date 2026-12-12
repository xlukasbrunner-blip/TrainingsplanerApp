import type { DayTemplate, Exercise, Macrocycle, Mesocycle, Session, SetEntry, Settings } from '../db/types'

export const FORMAT_VERSION = 2

export interface BackupData {
  exercises: Exercise[]
  dayTemplates: DayTemplate[]
  sessions: Session[]
  setEntries: SetEntry[]
  settings: Settings[]
  macrocycles: Macrocycle[]
  mesocycles: Mesocycle[]
}
export interface Backup {
  app: 'trainingsplaner'
  formatVersion: number
  exportedAt: string
  data: BackupData
}

const TABLES: (keyof BackupData)[] = ['exercises', 'dayTemplates', 'sessions', 'setEntries', 'settings', 'macrocycles', 'mesocycles']

export const createBackup = (data: BackupData, exportedAt: string): Backup => ({
  app: 'trainingsplaner', formatVersion: FORMAT_VERSION, exportedAt, data,
})

/** Prüft eine Datei vollständig, bevor irgendetwas ersetzt wird. Wirft einen verständlichen Fehler. */
export function readBackup(text: string): Backup {
  let file: Partial<Backup> | null
  try {
    file = JSON.parse(text)
  } catch {
    throw new Error('Das ist keine gültige Sicherungsdatei.')
  }
  if (!file || file.app !== 'trainingsplaner' || typeof file.formatVersion !== 'number' || !file.data) {
    throw new Error('Das ist keine Sicherungsdatei dieser App.')
  }
  if (file.formatVersion > FORMAT_VERSION) {
    throw new Error('Die Datei stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren.')
  }
  // Version 1 kannte noch keine Zyklen
  if (file.formatVersion === 1) file.data = { ...file.data, macrocycles: [], mesocycles: [] }
  for (const table of TABLES) {
    const rows: unknown = file.data[table]
    if (!Array.isArray(rows) || rows.some((r) => typeof r?.id !== 'string')) {
      throw new Error(`Die Datei ist unvollständig oder beschädigt (${table}).`)
    }
  }
  return file as Backup
}
