import type { DayTemplate, Exercise, Mesocycle, Slot } from '../db/types'
import { microsOf, planDays } from '../logic/cycle'
import { formatRange, plannedVolume, planHints } from '../logic/planning'
import { formatNumber } from '../logic/sets'
import { useSettings } from './hooks'

const SHORT = { intro: 'Intro', build: 'Aufbau', deload: 'Deload' }
const rirOf = (s: Slot) =>
  s.targetRir === undefined ? '' : `RIR ${formatNumber(s.targetRir)}${s.targetRirMax !== undefined ? `–${formatNumber(s.targetRirMax)}` : ''}`

/** Sätze und Ziel-RIR für jeden Mikrozyklus, dazu Volumen pro Muskel und Hinweise. */
export function PlanPreview({ meso, days, exercises }: { meso: Mesocycle; days: DayTemplate[]; exercises: Map<string, Exercise> }) {
  const { goalPresets, maxSetsPerSession } = useSettings()
  const micros = microsOf(meso)
  const planned = micros.map((m) => planDays(meso, days, exercises, goalPresets, m))
  const builds = planned.filter((_, i) => micros[i].kind === 'build')
  const hints = planHints(builds[0], builds[builds.length - 1], exercises, (slot) => goalPresets[slot?.goal ?? meso.goal][meso.level], maxSetsPerSession)
  const volumes = planned.map((p) => plannedVolume(p.flatMap((d) => d.slots), exercises))
  const peak = plannedVolume(builds[builds.length - 1].flatMap((d) => d.slots), exercises)
  const { sets: target } = goalPresets[meso.goal][meso.level]

  const head = (title: string) => (
    <tr className="text-left text-xs text-muted">
      <th className="sticky left-0 bg-card py-2 pr-2 font-normal">{title}</th>
      {micros.map((m) => (
        <th key={m.index} className="px-2 text-center font-normal whitespace-nowrap">{SHORT[m.kind]}{m.kind === 'build' && ` ${m.build + 1}`}</th>
      ))}
    </tr>
  )
  const nameCell = 'sticky left-0 w-28 min-w-28 bg-card py-2 pr-2 align-top break-words'

  return (
    <>
      {hints.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-semibold">Hinweise</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm">{hints.map((h) => <li key={h}>{h}</li>)}</ul>
          <p className="mt-3 text-xs text-muted">Nur zur Info. Du kannst den Block trotzdem so starten.</p>
        </section>
      )}
      <section className="card">
        <h2 className="font-semibold">Vorschau</h2>
        {days.map((day, d) => day.slots.length > 0 && (
          <div key={day.id} className="-mr-4 overflow-x-auto pr-4" tabIndex={0} role="region" aria-label={`Vorschau ${day.name}`}>
            <table className="mt-3 w-full text-sm">
              <thead>{head(day.name)}</thead>
              <tbody>
                {day.slots.map((slot, s) => (
                  <tr key={slot.id} className="border-t border-line">
                    <td className={nameCell}>{exercises.get(slot.exerciseId)?.name}</td>
                    {planned.map((p, m) => (
                      <td key={m} className="px-2 py-2 text-center align-top whitespace-nowrap tabular-nums">
                        {p[d].slots[s].sets} {p[d].slots[s].sets === 1 ? 'Satz' : 'Sätze'}
                        <span className="block text-xs text-muted">{rirOf(p[d].slots[s])}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>
      <section className="card">
        <h2 className="font-semibold">Sätze pro Muskel</h2>
        <p className="text-sm text-muted">Ziel im Aufbau: {formatRange(target)}. Abweichungen sind markiert.</p>
        <div className="-mr-4 overflow-x-auto pr-4" tabIndex={0} role="region" aria-label="Sätze pro Muskel">
          <table className="mt-2 w-full text-sm">
            <thead>{head('Muskel')}</thead>
            <tbody>
              {[...peak].sort((a, b) => b[1] - a[1]).map(([muscle]) => (
                <tr key={muscle} className="border-t border-line">
                  <td className={nameCell}>{muscle}</td>
                  {volumes.map((v, m) => {
                    const n = v.get(muscle) ?? 0
                    const off = micros[m].kind === 'build' && (n < target[0] ? '↓' : target[1] !== undefined && n > target[1] ? '↑' : '')
                    return (
                      <td key={m} className={`px-2 text-center whitespace-nowrap tabular-nums ${off ? 'text-danger' : ''}`}>
                        {formatNumber(n)}{off && <span aria-label={off === '↓' ? 'unter dem Ziel' : 'über dem Ziel'}> {off}</span>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
