import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { FactorEditor } from '../components/FactorEditor'
import { useSettings } from '../components/hooks'
import { Header, Labeled, NumberField, Select, Toggle } from '../components/ui'
import { db, newId, now } from '../db/db'
import { DEFAULT_PROGRESSION, TARGET_MUSCLE_CHOICES } from '../db/defaults'
import { MEASURE_TYPES, type Exercise, type MeasureType } from '../db/types'
import { schemeOptions } from '../logic/progression'

const blank = (): Exercise => ({
  id: newId(), name: '', measureType: 'weight', pattern: '', muscleFactors: {}, unilateral: false,
  defaultRestSec: 120, defaultProgression: 'double', roundingStepKg: 2.5, isMainLiftForWarmup: false,
  skillLevels: [], notes: '', updatedAt: now(), deleted: false,
})

export default function ExerciseEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const [ex, setEx] = useState<Exercise | null>(id ? null : blank)
  const [levels, setLevels] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (id) void db.exercises.get(id).then((found) => {
      if (!found) return navigate('/uebungen', { replace: true })
      setEx(found)
      setLevels(found.skillLevels.join('\n'))
    })
  }, [id, navigate])
  if (!ex) return null

  const set = (changes: Partial<Exercise>) => setEx({ ...ex, ...changes })
  const targets = TARGET_MUSCLE_CHOICES[ex.pattern]

  async function save() {
    if (!ex) return
    const name = ex.name.trim()
    if (!name) return setError('Bitte einen Namen eingeben.')
    if (!ex.pattern) return setError('Bitte ein Bewegungsmuster wählen.')
    const twin = await db.exercises.filter((e) => !e.deleted && e.id !== ex.id && e.name.toLowerCase() === name.toLowerCase()).first()
    if (twin) return setError(`„${name}“ gibt es schon.`)
    await db.exercises.put({
      ...ex, name, updatedAt: now(),
      skillLevels: levels.split('\n').map((l) => l.trim()).filter(Boolean),
    })
    navigate('/uebungen')
  }

  async function remove() {
    if (!ex) return
    const used = (await db.dayTemplates.toArray()).filter((d) => !d.deleted && d.slots.some((s) => s.exerciseId === ex.id))
    if (used.length) return setError(`Wird noch benutzt in: ${used.map((d) => d.name).join(', ')}. Bitte dort zuerst entfernen.`)
    if (!confirm(`„${ex.name}“ löschen? Alte Trainings bleiben erhalten.`)) return
    await db.exercises.update(ex.id, { deleted: true, updatedAt: now() })
    navigate('/uebungen')
  }

  return (
    <>
      <Header title={id ? 'Übung bearbeiten' : 'Neue Übung'} back="/uebungen">
        <button className="btn btn-main" onClick={save}>Speichern</button>
      </Header>
      {error && <p role="alert" className="mb-4 text-danger">{error}</p>}
      <div className="space-y-4">
        <section className="card space-y-4">
          <Labeled label="Name">
            <input className="field" value={ex.name} onChange={(e) => set({ name: e.target.value })} />
          </Labeled>
          <Labeled label="Messart">
            <Select<MeasureType> label="Messart" value={ex.measureType} options={MEASURE_TYPES}
              onChange={(measureType) => set({ measureType, defaultProgression: DEFAULT_PROGRESSION[measureType] })} />
          </Labeled>
          {ex.measureType === 'skill' && (
            <Labeled label="Skill-Stufen, eine pro Zeile, leichteste zuerst">
              <textarea className="field" rows={5} placeholder={'Tuck\nAdvanced Tuck\nOne Leg\nStraddle\nFull'} value={levels} onChange={(e) => setLevels(e.target.value)} />
            </Labeled>
          )}
          <Labeled label="Bewegungsmuster" hint="Füllt die Muskelfaktoren mit Standardwerten.">
            <select className="field" value={ex.pattern}
              onChange={(e) => set({ pattern: e.target.value, muscleFactors: { ...settings.patternDefaultFactors[e.target.value] } })}>
              <option value="" disabled>Bitte wählen</option>
              {Object.keys(settings.patternDefaultFactors).map((p) => <option key={p}>{p}</option>)}
            </select>
          </Labeled>
          {targets && (
            <div>
              <p className="mb-1 text-sm text-muted">Zielmuskel</p>
              <div className="flex gap-2">
                {targets.map((m) => (
                  <button key={m} className={`btn flex-1 ${ex.muscleFactors[m] === 1 ? 'btn-main' : ''}`} onClick={() => set({ muscleFactors: { [m]: 1 } })}>{m}</button>
                ))}
              </div>
            </div>
          )}
          <Toggle label="Einseitig (links/rechts getrennt)" checked={ex.unilateral} onChange={(unilateral) => set({ unilateral })} />
        </section>

        <details className="card">
          <summary className="font-medium">Muskelfaktoren (0 bis 1)</summary>
          <div className="mt-4"><FactorEditor value={ex.muscleFactors} onChange={(muscleFactors) => set({ muscleFactors })} /></div>
        </details>

        <section className="card space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Labeled label="Standard-Pause (Sek.)">
              <NumberField label="Standard-Pause" value={ex.defaultRestSec} onChange={(n) => set({ defaultRestSec: n ?? 0 })} />
            </Labeled>
            <Labeled label="Rundungsschritt (kg)">
              <NumberField label="Rundungsschritt" value={ex.roundingStepKg} onChange={(n) => set({ roundingStepKg: n || 2.5 })} />
            </Labeled>
          </div>
          <Labeled label="Standard-Progression" hint="Gilt, wenn die Übung Assist ist. Main-Übungen folgen dem Block (Standard: RIR-Progression).">
            <Select label="Standard-Progression" value={ex.defaultProgression} options={schemeOptions(ex.measureType)} onChange={(defaultProgression) => set({ defaultProgression })} />
          </Labeled>
          <Toggle label="Hauptübung für Aufwärmsätze" checked={ex.isMainLiftForWarmup} onChange={(isMainLiftForWarmup) => set({ isMainLiftForWarmup })} />
          <Labeled label="Notiz (z. B. Technik)">
            <textarea className="field" rows={3} value={ex.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Labeled>
        </section>
        {id && <button className="btn btn-danger w-full" onClick={remove}>Übung löschen</button>}
      </div>
    </>
  )
}
