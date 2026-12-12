import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useExerciseMap } from '../components/hooks'
import { Header, Toggle } from '../components/ui'
import { addFromCatalog, missingFrom } from '../db/exerciseCatalog'

export default function ExerciseCatalog() {
  const navigate = useNavigate()
  const map = useExerciseMap()
  const [off, setOff] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  if (!map) return null
  const items = missingFrom([...map.values()])
  const chosen = items.filter((i) => !off.has(i.name))
  const patterns = [...new Set(items.map((i) => i.pattern))]

  const toggle = (names: string[], on: boolean) => {
    const next = new Set(off)
    for (const name of names) on ? next.delete(name) : next.add(name)
    setOff(next)
  }

  async function add() {
    setSaving(true)
    await addFromCatalog(new Set(chosen.map((i) => i.name)))
    navigate('/uebungen')
  }

  return (
    <>
      <Header title="Übungsliste" back="/uebungen">
        <button className="btn btn-main" disabled={!chosen.length || saving} onClick={add}>{chosen.length} übernehmen</button>
      </Header>
      {items.length === 0 ? <p className="text-muted">Du hast schon alle Übungen aus der Liste.</p> : (
        <>
          <p className="mb-3 text-muted">Nimm die Haken bei Übungen weg, die du nicht brauchst. Du kannst später alles ändern, löschen oder nachholen.</p>
          <div className="mb-4 flex gap-2">
            <button className="btn flex-1" onClick={() => setOff(new Set())}>Alle</button>
            <button className="btn flex-1" onClick={() => toggle(items.map((i) => i.name), false)}>Keine</button>
          </div>
          <div className="space-y-4">
            {patterns.map((pattern) => (
              <section key={pattern} className="card">
                <h2 className="mb-1 font-semibold">{pattern}</h2>
                {items.filter((i) => i.pattern === pattern).map((i) => (
                  <Toggle key={i.name} label={i.name} checked={!off.has(i.name)} onChange={(on) => toggle([i.name], on)} />
                ))}
              </section>
            ))}
          </div>
        </>
      )}
    </>
  )
}
