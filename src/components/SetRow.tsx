import { useState } from 'react'
import { db, now } from '../db/db'
import type { Exercise, SetEntry, SetValues, Side, Slot } from '../db/types'
import { fieldsFor, pickValues } from '../logic/sets'
import { NumberField } from './ui'

export interface RowId { setIndex: number; isWarmup: boolean; side?: Side }

/** Eine Zeile = ein Satz. Offen: vorausgefüllter Vorschlag. Abgehakt: gespeichert, weiter änderbar. */
export function SetRow({ row, slot, exercise, saved, suggestion, onSave }: {
  row: RowId; slot: Slot; exercise: Exercise; saved?: SetEntry; suggestion: SetValues; onSave: (v: SetValues) => Promise<void>
}) {
  // Getipptes gehört zu einem bestimmten Zustand (offen oder gespeicherter Satz) und verfällt, wenn der wechselt.
  const [draft, setDraft] = useState<{ savedId?: string; values: SetValues }>({ values: {} })
  const [tried, setTried] = useState(false)
  const edits = draft.savedId === saved?.id ? draft.values : {}
  const isSkill = exercise.measureType === 'skill'
  const fields = fieldsFor(exercise.measureType, slot.unit)
  const values: SetValues = { ...(saved ? pickValues(saved) : suggestion), ...edits }
  const name = `${row.isWarmup ? 'W' : ''}${row.setIndex + 1}${row.side ?? ''}`
  const isComplete = (v: SetValues) => fields.every((f) => !f.required || v[f.key] !== undefined)

  function change(changes: SetValues) {
    setDraft({ savedId: saved?.id, values: { ...edits, ...changes } })
    if (saved && isComplete({ ...values, ...changes })) void db.setEntries.update(saved.id, { ...changes, updatedAt: now() })
  }

  async function toggle() {
    if (saved) {
      // Haken entfernen: Der Satz ist wieder offen, die Werte bleiben stehen.
      setDraft({ values })
      await db.setEntries.update(saved.id, { deleted: true, updatedAt: now() })
      return
    }
    if (!isComplete(values)) return setTried(true)
    setTried(false)
    // Nur Felder speichern, die zur Messart gehören
    const keep: SetValues = {}
    for (const { key } of fields) if (values[key] !== undefined) keep[key] = values[key]
    if (isSkill && values.skillLevel) keep.skillLevel = values.skillLevel
    await onSave(keep)
  }

  return (
    <div className={`rounded-xl p-2 ${saved ? 'bg-accent/15' : ''}`}>
      {isSkill && exercise.skillLevels.length > 0 && (
        <select className="field mb-2" aria-label={`Stufe Satz ${name}`} value={values.skillLevel ?? ''} onChange={(e) => change({ skillLevel: e.target.value })}>
          <option value="" disabled>Stufe wählen</option>
          {exercise.skillLevels.map((l) => <option key={l}>{l}</option>)}
        </select>
      )}
      <div className="flex items-end gap-2">
        <span className="w-8 shrink-0 pb-2 text-center font-medium text-muted">{name}</span>
        {fields.map((f) => (
          <div key={f.key} className="min-w-0 flex-1">
            <span className="block text-center text-xs text-muted">{f.label}</span>
            <NumberField className="px-1 text-center" label={`${f.label} Satz ${name}`} max={f.key === 'rir' ? 10 : undefined}
              value={values[f.key]} invalid={tried && f.required && values[f.key] === undefined} onChange={(n) => change({ [f.key]: n })} />
          </div>
        ))}
        <button className={`size-12 shrink-0 rounded-xl border text-xl ${saved ? 'border-accent bg-accent text-on-accent' : 'border-line bg-field'}`}
          aria-label={`Satz ${name} erledigt`} aria-pressed={!!saved} onClick={toggle}>✓</button>
      </div>
      {tried && !saved && !isComplete(values) && <p role="alert" className="mt-1 text-sm text-danger">Bitte die markierten Felder ausfüllen.</p>}
    </div>
  )
}
