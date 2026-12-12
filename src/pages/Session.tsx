import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useExerciseMap, useSettings } from '../components/hooks'
import { SetRow, type RowId } from '../components/SetRow'
import { timer } from '../components/timerStore'
import { Header, Labeled, NoteField, Select } from '../components/ui'
import { db, deleteSession, newId, now } from '../db/db'
import { changeScheme } from '../db/cycles'
import type { Exercise, Mesocycle, Session, SetEntry, SetValues, Side, Slot } from '../db/types'
import { microsOf } from '../logic/cycle'
import { formatSuggestion, looksFatigued, pastUnits, schemeOf, schemeOptions, suggest, valuesForSet } from '../logic/progression'
import { parseQuickEntry } from '../logic/quickEntry'
import { formatSets, formatTarget, lastTime } from '../logic/sets'
import { restAfterSet } from '../logic/slots'
import { suggestWarmup } from '../logic/warmup'

const workSets = (session: Session, slot: Slot) => Math.max(0, slot.sets + (session.extraSets[slot.id] ?? 0))
const updateSession = (id: string, changes: object) => db.sessions.update(id, { ...changes, updatedAt: now() })
const sameRow = (a: RowId, b: RowId) => a.setIndex === b.setIndex && a.isWarmup === b.isWarmup && a.side === b.side

export default function SessionPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const exercises = useExerciseMap()
  const session = useLiveQuery(async () => (await db.sessions.get(id!)) ?? null, [id])
  const entries = useLiveQuery(() => db.setEntries.where('sessionId').equals(id!).filter((e) => !e.deleted).toArray(), [id])
  const mesoId = session?.mesoId
  const meso = useLiveQuery(async () => (mesoId ? await db.mesocycles.get(mesoId) : undefined), [mesoId])
  if (session === null || session?.deleted) return <Header title="Training nicht gefunden" back="/" />
  if (!session || !entries || !exercises) return null

  const micro = meso && microsOf(meso)[session.microIndex ?? -1]

  async function finish() {
    if (!session || !entries) return
    if (entries.length === 0) {
      if (!confirm('Es ist noch kein Satz gespeichert. Training verwerfen?')) return
      await deleteSession(session.id)
      timer.stop()
      return navigate('/')
    }
    if (!session.endedAt) {
      if (!confirm('Training beenden?')) return
      await updateSession(session.id, { endedAt: now() })
      timer.stop()
    }
    navigate(`/training/${session.id}/fertig`)
  }

  return (
    <>
      <Header title={session.name} back={session.endedAt ? `/training/${session.id}/fertig` : '/'}>
        <button className="btn btn-main" onClick={finish}>{session.endedAt ? 'Fertig' : 'Beenden'}</button>
      </Header>
      {meso && micro && <p className="mb-3 text-sm text-muted">{meso.name} · {micro.label}</p>}
      <div className="space-y-4">
        {session.slots.map((slot, i) => {
          const exercise = exercises.get(slot.exerciseId)
          return exercise && (
            <SlotCard key={slot.id} session={session} slot={slot} exercise={exercise} meso={meso}
              earlier={session.slots.slice(0, i).flatMap((s) => exercises.get(s.exerciseId) ?? [])}
              entries={entries.filter((e) => e.slotId === slot.id)} />
          )
        })}
        <NoteField label="Notiz zum Training" value={session.notes} onChange={(notes) => updateSession(session.id, { notes })} />
      </div>
    </>
  )
}

function SlotCard({ session, slot, exercise, meso, earlier, entries }: {
  session: Session; slot: Slot; exercise: Exercise; meso?: Mesocycle; earlier: Exercise[]; entries: SetEntry[]
}) {
  const settings = useSettings()
  const type = exercise.measureType
  const history = useLiveQuery(async () => {
    const all = await db.setEntries.where('exerciseId').equals(slot.exerciseId).toArray()
    const sessions = (await db.sessions.bulkGet([...new Set(all.map((e) => e.sessionId))])).filter((s) => !!s)
    return {
      last: lastTime(all, slot, session.id, session.startedAt),
      past: pastUnits(all, new Map(sessions.map((s) => [s.id, s])), slot, session.id, session.startedAt),
    }
  }, [slot.id, session.id])
  if (!history) return null
  const { last, past } = history
  const scheme = schemeOf(slot, exercise)
  const suggestion = suggest({
    slot, exercise, past, bodyweightKg: settings.bodyweightKg, maxE1rmChange: settings.maxE1rmChangePct / 100,
    microKind: session.microKind, mesoId: session.mesoId, microIndex: session.microIndex,
  })
  const suggestionText = formatSuggestion(suggestion, slot, exercise, settings.atMeans)
  const prefill = (setIndex: number, side?: Side) => valuesForSet(suggestion, entries, setIndex, side)

  // Schon gespeicherte Seiten bleiben sichtbar, auch wenn die Übung später umgestellt wurde.
  const sides: (Side | undefined)[] = exercise.unilateral ? ['L', 'R'] : [undefined]
  const rowsOf = (setIndex: number, isWarmup: boolean): RowId[] => {
    const rows = sides.map((side) => ({ setIndex, isWarmup, side }))
    const extra = entries.filter((e) => e.setIndex === setIndex && e.isWarmup === isWarmup && !rows.some((r) => sameRow(r, e)))
    return extra.length ? extra.map((e) => ({ setIndex, isWarmup, side: e.side })) : rows
  }
  const makeRows = (count: number, isWarmup: boolean) => Array.from({ length: count }, (_, i) => rowsOf(i, isWarmup)).flat()
  const savedCount = (isWarmup: boolean) => Math.max(0, ...entries.filter((e) => e.isWarmup === isWarmup).map((e) => e.setIndex + 1))
  const warmups = session.endedAt ? [] : suggestWarmup({
    slot, exercise, earlier, schemes: settings.warmupSchemes, barKg: settings.barWeightKg,
    firstWorkKg: entries.find((e) => !e.isWarmup && e.setIndex === 0)?.weightKg ?? suggestion.valuesFor(0).weightKg,
  })
  const warmupCount = Math.max(session.warmupSets[slot.id] ?? warmups.length, savedCount(true))
  const workCount = Math.max(workSets(session, slot), savedCount(false))
  const workRows = makeRows(workCount, false)

  const changeWarmups = (n: number) => updateSession(session.id, { [`warmupSets.${slot.id}`]: n })
  const changeWork = (n: number) => updateSession(session.id, { [`extraSets.${slot.id}`]: n - slot.sets })

  /** Speichert einen Satz. Doppeltes Tippen legt keinen zweiten an. */
  const addEntry = (row: RowId, values: SetValues) =>
    db.transaction('rw', db.setEntries, async () => {
      const existing = await db.setEntries.where('sessionId').equals(session.id).toArray()
      if (existing.some((e) => !e.deleted && e.slotId === slot.id && sameRow(e, row))) return
      await db.setEntries.add({
        ...values, id: newId(), sessionId: session.id, slotId: slot.id, exerciseId: exercise.id, role: slot.role,
        setIndex: row.setIndex, isWarmup: row.isWarmup, ...(row.side && { side: row.side }),
        // Beim Nachtragen in alte Trainings zählt deren Datum
        completedAt: session.endedAt ?? now(), updatedAt: now(), deleted: false,
      })
    })

  function startRest(row: RowId, saved: RowId[]) {
    if (session.endedAt) return
    const otherSideOpen = !!row.side
      && !saved.some((r) => r.setIndex === row.setIndex && r.isWarmup === row.isWarmup && r.side !== row.side)
    const sec = restAfterSet({
      slot, slots: session.slots, setIndex: row.setIndex, isWarmup: row.isWarmup, otherSideOpen,
      plannedSets: (s) => workSets(session, s),
    })
    if (sec) timer.start(sec, exercise.name)
  }

  async function saveRow(row: RowId, values: SetValues) {
    startRest(row, entries)
    await addEntry(row, values)
  }

  /** Füllt der Reihe nach die offenen Sätze; reichen sie nicht, kommen neue dazu. */
  async function saveQuick(sets: SetValues[]) {
    const open = workRows.filter((r) => !entries.some((e) => sameRow(e, r)))
    for (let i = workCount; open.length < sets.length; i++) open.push(...rowsOf(i, false))
    const used = open.slice(0, sets.length)
    const lastRow = used[used.length - 1]
    startRest(lastRow, [...entries, ...used.slice(0, -1)])
    if (lastRow.setIndex >= workCount) await changeWork(lastRow.setIndex + 1)
    for (const [i, values] of sets.entries()) {
      const skillLevel = type === 'skill' ? prefill(used[i].setIndex, used[i].side).skillLevel : undefined
      await addEntry(used[i], skillLevel ? { ...values, skillLevel } : values)
    }
  }

  return (
    <section className="card p-3" aria-label={exercise.name}>
      <div className="flex items-baseline gap-2">
        <span className="font-semibold text-accent">{slot.group}{slot.groupOrder}</span>
        <h2 className="min-w-0 flex-1 text-lg font-semibold">{exercise.name}</h2>
        <span className="text-sm text-muted">{slot.role === 'main' ? 'Main' : 'Assist'}</span>
      </div>
      <dl className="mt-1 mb-3 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
        <dt className="text-muted">Soll</dt>
        <dd>{formatTarget(slot, type)}</dd>
        {suggestionText && <><dt className="text-muted">Vorschlag</dt><dd className="font-medium">{suggestionText}</dd></>}
        <dt className="text-muted">Letztes Mal</dt>
        <dd>{formatSets(last, type, settings.atMeans) || '–'}</dd>
      </dl>
      {suggestion.reason && !session.endedAt && <p className="mb-2 text-sm text-muted">{suggestion.reason}</p>}
      {!session.endedAt && looksFatigued(past, type) && (
        <p className="mb-2 text-sm text-danger">Gleiches Gewicht fühlt sich zweimal in Folge schwerer an. Ermüdung? Deload erwägen.</p>
      )}
      {[exercise.notes, slot.notes].filter(Boolean).map((text, i) => (
        <p key={i} className="mb-2 text-sm whitespace-pre-line text-muted">{text}</p>
      ))}

      <div className="space-y-2">
        {[...makeRows(warmupCount, true), ...workRows].map((row) => (
          <SetRow key={`${row.isWarmup}-${row.setIndex}-${row.side}`} row={row} slot={slot} exercise={exercise}
            saved={entries.find((e) => sameRow(e, row))}
            suggestion={row.isWarmup ? warmups[row.setIndex] ?? {} : prefill(row.setIndex, row.side)}
            onSave={(values) => saveRow(row, values)} />
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <button className="btn px-3" onClick={() => changeWork(workCount + 1)}>+ Satz</button>
        <button className="btn px-3" disabled={savedCount(false) >= workCount} onClick={() => changeWork(workCount - 1)}>− Satz</button>
        <button className="btn px-3" onClick={() => changeWarmups(warmupCount + 1)}>+ Aufwärmen</button>
        {warmupCount > 0 && (
          <button className="btn px-3" disabled={savedCount(true) >= warmupCount} onClick={() => changeWarmups(warmupCount - 1)}>− Aufwärmen</button>
        )}
      </div>

      <details className="mt-2">
        <summary className="py-2 text-sm text-muted">Schnelleingabe, Progression und Notiz{session.exerciseNotes[slot.id] && ' (vorhanden)'}</summary>
        <div className="space-y-2">
          <QuickEntry exercise={exercise} atMeans={settings.atMeans} onSave={saveQuick} />
          {!session.endedAt && (
            <Labeled label="Progression" hint="Gilt ab sofort, auch für die nächsten Einheiten dieses Tages.">
              <Select label={`Progression ${exercise.name}`} value={scheme} options={schemeOptions(type)}
                onChange={(p) => changeScheme(session, slot.id, p, meso && microsOf(meso)[session.microIndex ?? -1])} />
            </Labeled>
          )}
          <NoteField label="Notiz zur Übung heute" value={session.exerciseNotes[slot.id] ?? ''}
            onChange={(text) => updateSession(session.id, { [`exerciseNotes.${slot.id}`]: text })} />
        </div>
      </details>
    </section>
  )
}

function QuickEntry({ exercise, atMeans, onSave }: {
  exercise: Exercise; atMeans: 'RIR' | 'RPE'; onSave: (sets: SetValues[]) => Promise<void>
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  return (
    <form onSubmit={async (e) => {
      e.preventDefault()
      const result = parseQuickEntry(text, exercise.measureType, atMeans)
      if (!result.ok) return setError(result.error)
      setText('')
      setError('')
      await onSave(result.sets)
    }}>
      <div className="flex gap-2">
        <input className="field" aria-label={`Schnelleingabe ${exercise.name}`} autoComplete="off" autoCapitalize="off" spellCheck={false}
          placeholder={`Schnelleingabe (@ = ${atMeans})`} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn px-3">Eintragen</button>
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
    </form>
  )
}
