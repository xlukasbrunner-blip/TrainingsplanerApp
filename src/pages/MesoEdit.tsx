import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useDays, useExerciseMap, useMacros, useMesoDays, useMesos, useSettings } from '../components/hooks'
import { PlanPreview } from '../components/PlanPreview'
import { RotationAssistant } from '../components/RotationAssistant'
import { Header, Labeled, NumberField, Select, Toggle } from '../components/ui'
import { activateMeso, addDaysToMeso, deleteMeso, moveDay } from '../db/cycles'
import { db, now } from '../db/db'
import { GOALS, type DayTemplate, type Mesocycle } from '../db/types'
import { defaultRirPlan, progressOf } from '../logic/cycle'
import { schemeOptions } from '../logic/progression'
import { formatRange } from '../logic/planning'

export default function MesoEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { goalPresets } = useSettings()
  const days = useMesoDays(id)
  const macros = useMacros()
  const exercises = useExerciseMap()
  const sessions = useLiveQuery(() => db.sessions.filter((s) => s.mesoId === id && !s.deleted).toArray(), [id])
  const [meso, setMeso] = useState<Mesocycle | null>(null)

  useEffect(() => {
    void db.mesocycles.get(id!).then((m) => (m && !m.deleted ? setMeso(m) : navigate('/plan', { replace: true })))
  }, [id, navigate])
  if (!meso || !days || !macros || !sessions || !exercises) return null

  /** Jede Änderung wird sofort gespeichert. */
  function update(changes: Partial<Mesocycle>) {
    setMeso({ ...meso!, ...changes })
    void db.mesocycles.update(meso!.id, { ...changes, updatedAt: now() })
  }
  /** Ziel, Level oder Länge geändert: RIR-Verlauf neu vorschlagen */
  const reshape = (changes: Partial<Mesocycle>) => {
    const next = { ...meso, ...changes }
    update({ ...changes, rirPlan: defaultRirPlan(goalPresets[next.goal][next.level], next.numBuildMicros) })
  }

  const preset = goalPresets[meso.goal][meso.level]
  const started = sessions.length > 0 || meso.skippedDays.length > 0
  const { micro } = progressOf(meso, days, sessions)
  const canStart = days.some((d) => d.slots.length > 0)

  async function activate() {
    const other = (await db.mesocycles.toArray()).find((m) => m.status === 'active' && !m.deleted && m.id !== meso!.id)
    if (other && !confirm(`„${other.name}“ läuft noch. Pausieren und diesen Block starten?`)) return
    await activateMeso(meso!.id)
    navigate('/')
  }

  return (
    <>
      <Header title={meso.name || 'Block'} back="/plan">
        {meso.status !== 'active' && <button className="btn btn-main" disabled={!canStart} onClick={activate}>{started ? 'Fortsetzen' : 'Block starten'}</button>}
      </Header>
      {meso.status === 'active' && <p className="mb-4 text-accent">Läuft gerade{micro && `: ${micro.label}`}</p>}

      <div className="space-y-4">
        <section className="card space-y-4">
          <Labeled label="Name">
            <input className="field" value={meso.name} onChange={(e) => update({ name: e.target.value })} />
          </Labeled>
          <div className="grid grid-cols-2 gap-4">
            <Labeled label="Ziel">
              <Select label="Ziel" value={meso.goal} options={GOALS} onChange={(goal) => reshape({ goal })} />
            </Labeled>
            <Labeled label="Level">
              <Select label="Level" value={meso.level} options={{ F: 'Fortgeschritten', A: 'Anfänger' }} onChange={(level) => reshape({ level })} />
            </Labeled>
          </div>
          <p className="text-sm text-muted">
            {formatRange(preset.sets)} Sätze pro Muskel und Mikrozyklus (unteres Limit {preset.setsFloor}) · {formatRange(preset.intensity)} % ·
            RIR {formatRange(preset.rir)} · {formatRange(preset.frequency)} Tage pro Muster. {preset.cadence}
          </p>
          {macros.length > 0 && (
            <Labeled label="Makrozyklus">
              <Select label="Makrozyklus" value={meso.macroId ?? ''} options={{ '': 'Keiner', ...Object.fromEntries(macros.map((m) => [m.id, m.name])) }}
                onChange={(macroId) => update({ macroId: macroId || undefined })} />
            </Labeled>
          )}
        </section>

        <section className="card space-y-3">
          <h2 className="font-semibold">Aufbau</h2>
          <Toggle label="Intro-Mikrozyklus" hint={started ? 'Nach dem Start nicht mehr änderbar.' : 'Vorsichtig starten mit RIR 3–4 und etwas weniger Sätzen'}
            disabled={started} checked={meso.hasIntroMicro} onChange={(hasIntroMicro) => update({ hasIntroMicro })} />
          <Labeled label="Aufbau-Mikrozyklen">
            <Select label="Aufbau-Mikrozyklen" value={String(meso.numBuildMicros)} options={{ 3: '3', 4: '4', 5: '5', 6: '6' }}
              onChange={(n) => reshape({ numBuildMicros: Number(n) })} />
          </Labeled>
          <Toggle label="Deload-Mikrozyklus" hint="Etwa halbe Sätze, RIR +2"
            checked={meso.hasDeloadMicro} onChange={(hasDeloadMicro) => update({ hasDeloadMicro })} />
          <Labeled label="Progression für Main-Übungen" hint="Assist-Übungen folgen dem Schema, das bei der Übung eingestellt ist. Jeder Platz im Tag kann abweichen.">
            <Select label="Progression für Main-Übungen" value={meso.defaultProgression}
              options={schemeOptions("weight")}
              onChange={(defaultProgression) => update({ defaultProgression })} />
          </Labeled>
          <fieldset>
            <legend className="mb-1 text-sm text-muted">Ziel-RIR je Aufbau-Mikrozyklus (bei RIR-Progression)</legend>
            <div className="flex gap-2">
              {meso.rirPlan.map((rir, i) => (
                <NumberField key={`${meso.rirPlan.length}-${i}`} className="px-1 text-center" label={`RIR Aufbau ${i + 1}`} max={6} value={rir}
                  onChange={(n) => n !== undefined && update({ rirPlan: meso.rirPlan.map((x, k) => (k === i ? n : x)) })} />
              ))}
            </div>
          </fieldset>
        </section>

        <DaySection meso={meso} days={days} />
        <RotationAssistant meso={meso} exercises={exercises} />
        {canStart && <PlanPreview meso={meso} days={days} exercises={exercises} />}

        <button className="btn btn-danger w-full" onClick={async () => {
          if (!confirm(`„${meso.name}“ mit seinen Tagen löschen? Gemachte Trainings bleiben erhalten.`)) return
          await deleteMeso(meso.id)
          navigate('/plan')
        }}>Block löschen</button>
      </div>
    </>
  )
}

function DaySection({ meso, days }: { meso: Mesocycle; days: DayTemplate[] }) {
  const templates = useDays()
  const mesos = useMesos()
  const [chosen, setChosen] = useState<string[]>([])
  if (!templates || !mesos) return null
  const others = mesos.filter((m) => m.id !== meso.id)

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">Tage im Mikrozyklus</h2>
      <p className="text-sm text-muted">Sie kommen der Reihe nach dran, egal an welchem Wochentag.</p>
      <ol className="space-y-2">
        {days.map((d, i) => (
          <li key={d.id} className="flex items-center rounded-xl border border-line">
            <Link to={`/tage/${d.id}`} className="min-w-0 flex-1 p-3">
              <span className="block font-medium">{d.name}</span>
              <span className="text-sm text-muted">{d.slots.length} {d.slots.length === 1 ? 'Übung' : 'Übungen'}</span>
            </Link>
            <button className="size-11 disabled:opacity-25" aria-label={`${d.name} nach oben`} disabled={i === 0} onClick={() => moveDay(days, i, -1)}>↑</button>
            <button className="size-11 disabled:opacity-25" aria-label={`${d.name} nach unten`} disabled={i === days.length - 1} onClick={() => moveDay(days, i, 1)}>↓</button>
          </li>
        ))}
      </ol>
      {templates.length > 0 && (
        <details open={days.length === 0}>
          <summary className="py-2 text-accent">Aus Vorlagen übernehmen</summary>
          {templates.map((t) => (
            <Toggle key={t.id} label={t.name} checked={chosen.includes(t.id)}
              onChange={(on) => setChosen(on ? [...chosen, t.id] : chosen.filter((x) => x !== t.id))} />
          ))}
          <button className="btn btn-main mt-2 w-full" disabled={chosen.length === 0} onClick={async () => {
            await addDaysToMeso(meso.id, chosen.map((c) => templates.find((t) => t.id === c)!))
            setChosen([])
          }}>Übernehmen</button>
          <p className="mt-2 text-xs text-muted">Die Tage werden kopiert. Deine Vorlagen bleiben unverändert.</p>
        </details>
      )}
      {others.length > 0 && (
        <select className="field" aria-label="Tage aus einem anderen Block übernehmen" value="" onChange={async (e) => {
          const from = e.target.value
          const source = (await db.dayTemplates.filter((d) => d.mesoId === from && !d.deleted).toArray()).sort((a, b) => a.order - b.order)
          await addDaysToMeso(meso.id, source)
        }}>
          <option value="" disabled>Tage aus einem anderen Block …</option>
          {others.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      )}
      <button className="btn w-full" onClick={() => addDaysToMeso(meso.id, [{ name: `Tag ${days.length + 1}`, slots: [] }])}>+ Leerer Tag</button>
    </section>
  )
}
