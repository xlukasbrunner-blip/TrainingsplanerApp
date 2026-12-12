import { expect, it } from 'vitest'
import { createBackup, readBackup, type BackupData } from './backup'

const empty: BackupData = { exercises: [], dayTemplates: [], sessions: [], setEntries: [], settings: [], macrocycles: [], mesocycles: [] }

it('liest den eigenen Export unverändert wieder ein', () => {
  const data = { ...empty, exercises: [{ id: '1', name: 'Klimmzüge' }] } as BackupData
  const backup = createBackup(data, '2026-01-01T00:00:00Z')
  expect(readBackup(JSON.stringify(backup))).toEqual(backup)
})

it('liest Sicherungen aus Phase 1 ohne Zyklen', () => {
  const { macrocycles: _a, mesocycles: _b, ...old } = empty
  const file = { app: 'trainingsplaner', formatVersion: 1, exportedAt: '', data: old }
  expect(readBackup(JSON.stringify(file)).data).toEqual(empty)
})

it('lehnt fremde, beschädigte und zu neue Dateien ab', () => {
  const good = createBackup(empty, '')
  expect(() => readBackup('kein json')).toThrow()
  expect(() => readBackup('null')).toThrow()
  expect(() => readBackup('{"a":1}')).toThrow()
  expect(() => readBackup(JSON.stringify({ ...good, formatVersion: 99 }))).toThrow(/neueren/)
  expect(() => readBackup(JSON.stringify({ ...good, data: { ...empty, sessions: undefined } }))).toThrow(/sessions/)
  expect(() => readBackup(JSON.stringify({ ...good, data: { ...empty, sessions: [{}] } }))).toThrow(/sessions/)
})
