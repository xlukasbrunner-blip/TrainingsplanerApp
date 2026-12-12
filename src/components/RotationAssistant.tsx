import { useState } from 'react'
import { addDaysToMeso } from '../db/cycles'
import { newId } from '../db/db'
import type { Exercise, Mesocycle, Role } from '../db/types'
import { newSlot, rotationGrid, sortSlots } from '../logic/planning'
import { Labeled, Select } from './ui'

const NEXT = { main: 'assist', assist: 'none', none: 'main' } as const
const LABEL = { main: 'Main', assist: 'Assist', none: '–' }
type Cell = Role | 'none'

/** Raster aus Abschnitt 10: Muster und Anzahl Tage wählen, Rollen anpassen, Übungen wählen, Tage anlegen. */
export function RotationAssistant({ meso, exercises }: { meso: Mesocycle; exercises: Map<string, Exercise> }) {
  const [name, setName] = useState('Pull')
  const [patterns, setPatterns] = useState<string[]>([])
  const [count, setCount] = useState(3)
  const [grid, setGrid] = useState<Cell[][]>([])
  const [picked, setPicked] = useState<Record<string, string>>({})

  const usable = [...exercises.values()].filter((e) => !e.deleted).sort((a, b) => a.name.localeCompare(b.name, 'de'))
  const available = [...new Set(usable.map((e) => e.pattern))].sort((a, b) => a.localeCompare(b, 'de'))
  const choices = (pattern: string) => usable.filter((e) => e.pattern === pattern)
  const exerciseFor = (pattern: string, role: Role) => picked[`${role}|${pattern}`] ?? choices(pattern)[0].id

  function shape(nextPatterns: string[], nextCount: number) {
    setPatterns(nextPatterns)
    setCount(nextCount)
    setGrid(rotationGrid(nextPatterns.length, nextCount))
  }

  async function create() {
    const days = grid.map((row, d) => ({
      name: `${name.trim() || 'Tag'} ${d + 1}`,
      slots: sortSlots(row.flatMap((cell, p) =>
        cell === 'none' ? [] : [{ ...newSlot(newId(), exercises.get(exerciseFor(patterns[p], cell))!, cell, meso.goal), group: `g${p}` }]), exercises),
    }))
    await addDaysToMeso(meso.id, days)
    shape([], count)
  }

  return (
    <details className="card">
      <summary className="font-semibold">Raster-Assistent: Main und Assist rotieren</summary>
      <div className="mt-3 space-y-4">
        {available.length === 0 ? <p className="text-muted">Lege zuerst unter „Übungen“ Übungen an.</p> : (
          <>
            <p className="text-sm text-muted">Jedes Muster ist an einem Tag die Hauptsache und an den anderen Assistenz.</p>
            <div className="grid grid-cols-2 gap-4">
              <Labeled label="Name der Tage"><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></Labeled>
              <Labeled label="Anzahl Tage">
                <Select label="Anzahl Tage" value={String(count)} options={{ 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' }} onChange={(n) => shape(patterns, Number(n))} />
              </Labeled>
            </div>
            <fieldset>
              <legend className="mb-1 text-sm text-muted">Bewegungsmuster</legend>
              <div className="flex flex-wrap gap-2">
                {available.map((p) => {
                  const on = patterns.includes(p)
                  return (
                    <button key={p} type="button" aria-pressed={on} className={`btn px-3 text-sm ${on ? 'btn-main' : ''}`}
                      onClick={() => shape(on ? patterns.filter((x) => x !== p) : [...patterns, p], count)}>{p}</button>
                  )
                })}
              </div>
            </fieldset>
            {patterns.map((p, col) => (
              <div key={p} className="space-y-2 rounded-xl border border-line p-3">
                <p className="font-medium">{p}</p>
                <div className="flex flex-wrap gap-2">
                  {grid.map((row, d) => (
                    <button key={d} type="button" className={`btn px-3 text-sm ${row[col] === 'main' ? 'btn-main' : ''}`}
                      aria-label={`${p}, Tag ${d + 1}: ${LABEL[row[col]]}. Tippen zum Ändern`}
                      onClick={() => setGrid(grid.map((r, i) => (i === d ? r.map((c, k) => (k === col ? NEXT[c] : c)) : r)))}>
                      Tag {d + 1}: {LABEL[row[col]]}
                    </button>
                  ))}
                </div>
                {(['main', 'assist'] as const).filter((role) => grid.some((r) => r[col] === role)).map((role) => (
                  <Labeled key={role} label={`${LABEL[role]}-Übung`}>
                    <Select label={`${LABEL[role]}-Übung ${p}`} value={exerciseFor(p, role)}
                      options={Object.fromEntries(choices(p).map((e) => [e.id, e.name]))}
                      onChange={(exerciseId) => setPicked({ ...picked, [`${role}|${p}`]: exerciseId })} />
                  </Labeled>
                ))}
              </div>
            ))}
            <button className="btn btn-main w-full" disabled={patterns.length === 0} onClick={create}>{count} {count === 1 ? 'Tag' : 'Tage'} anlegen</button>
          </>
        )}
      </div>
    </details>
  )
}
