import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useExerciseMap } from '../components/hooks'
import { Header, Labeled, NoteField, NumberField, Select } from '../components/ui'
import { db, newId, now } from '../db/db'
import { GOALS, PROGRESSIONS, type DayTemplate, type Exercise, type Goal, type Mesocycle, type Progression, type Slot } from '../db/types'
import { newSlot, sortSlots } from '../logic/planning'
import { schemeOf, schemeOptions } from '../logic/progression'
import { fieldsFor, formatTarget, usesSeconds } from '../logic/sets'
import { isLinked, moveSlot, relabel, toggleLink } from '../logic/slots'

const hasRir = (ex: Exercise) => fieldsFor(ex.measureType).some((f) => f.key === 'rir')

export default function DayEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const exercises = useExerciseMap()
  const [day, setDay] = useState<DayTemplate | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [beforeSort, setBeforeSort] = useState<Slot[] | null>(null)
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const mesoId = day?.mesoId
  const meso = useLiveQuery(async () => (mesoId ? await db.mesocycles.get(mesoId) : undefined), [mesoId])

  useEffect(() => {
    void db.dayTemplates.get(id!).then((d) => (d && !d.deleted ? setDay(d) : navigate('/tage', { replace: true })))
  }, [id, navigate])
  if (!day || !exercises) return null
  const back = mesoId ? `/plan/${mesoId}` : '/tage'

  /** Jede Änderung wird sofort gespeichert. */
  function update(changes: Partial<DayTemplate>) {
    const next = { ...day!, ...changes, updatedAt: now() }
    setDay(next)
    setBeforeSort(null)
    void db.dayTemplates.put(next)
  }
  const { slots } = day
  const setSlot = (slotId: string, changes: Partial<Slot>) =>
    update({ slots: slots.map((s) => (s.id === slotId ? { ...s, ...changes } : s)) })
  const setPairRest = (group: string, pairRestMode: Slot['pairRestMode']) =>
    update({ slots: slots.map((s) => (s.group === group ? { ...s, pairRestMode } : s)) })

  /** Ziehen am Griff: Beim Loslassen wandert die Übung an die Stelle unter dem Finger. */
  const dragHandlers = (i: number) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      setOpen(null)
      setDrag({ from: i, to: i })
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!drag) return
      if (e.clientY < 90) window.scrollBy(0, -12)
      else if (e.clientY > window.innerHeight - 110) window.scrollBy(0, 12)
      const boxes = [...list.current!.children].map((li) => li.getBoundingClientRect())
      const hit = boxes.findIndex((b) => e.clientY < b.bottom)
      setDrag({ from: i, to: hit < 0 ? boxes.length - 1 : hit })
    },
    onPointerUp: () => {
      if (drag && drag.to !== drag.from) {
        const step = drag.to > drag.from ? 1 : -1
        let next = slots
        for (let k = drag.from; k !== drag.to; k += step) next = moveSlot(next, k, step)
        update({ slots: next })
      }
      setDrag(null)
    },
    onPointerCancel: () => setDrag(null),
  })

  const choices = [...exercises.values()].filter((e) => !e.deleted).sort((a, b) => a.name.localeCompare(b.name, 'de'))

  return (
    <>
      <Header title="Tag bearbeiten" back={back} />
      <Labeled label="Name">
        <input className="field mb-4" value={day.name} onChange={(e) => update({ name: e.target.value })} />
      </Labeled>

      <ul ref={list}>
        {slots.map((slot, i) => {
          const ex = exercises.get(slot.exerciseId)
          if (!ex) return null
          const linked = isLinked(slots, i)
          const isPairStart = !linked && i + 1 < slots.length && isLinked(slots, i + 1)
          return (
            <li key={slot.id} className={linked ? 'mt-1' : 'mt-4'}>
              {isPairStart && (
                <div className="mb-1">
                  <Select label={`Pausenregel Paar ${slot.group}`} value={slot.pairRestMode}
                    options={{ afterEach: `Paar ${slot.group}: Pause nach jeder Übung`, afterRound: `Paar ${slot.group}: Pause nach dem Durchgang` }}
                    onChange={(mode) => setPairRest(slot.group, mode)} />
                </div>
              )}
              <div className={`card p-2 ${drag?.from === i ? 'opacity-50' : ''} ${drag && drag.to === i && drag.from !== i ? 'border-accent ring-2 ring-accent' : ''}`}>
                <div className="flex items-center">
                  <span className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center text-muted select-none" aria-hidden title="Ziehen zum Verschieben" {...dragHandlers(i)}>⠿</span>
                  <button className="min-w-0 flex-1 px-2 py-1 text-left" aria-expanded={open === slot.id} onClick={() => setOpen(open === slot.id ? null : slot.id)}>
                    <span className="block font-medium"><span className="text-accent">{slot.group}{slot.groupOrder}</span> {ex.name}</span>
                    <span className="text-sm text-muted">{slot.role === 'main' ? 'Main' : 'Assist'} · {formatTarget(slot, ex.measureType)}</span>
                  </button>
                  <button className="size-11 disabled:opacity-25" aria-label={`${ex.name} nach oben`} disabled={i === 0} onClick={() => update({ slots: moveSlot(slots, i, -1) })}>↑</button>
                  <button className="size-11 disabled:opacity-25" aria-label={`${ex.name} nach unten`} disabled={i === slots.length - 1} onClick={() => update({ slots: moveSlot(slots, i, 1) })}>↓</button>
                </div>
                {open === slot.id && (
                  <SlotForm slot={slot} exercise={ex} meso={meso} onChange={(c) => setSlot(slot.id, c)}>
                    {i > 0 && (
                      <button className="btn w-full" onClick={() => update({ slots: toggleLink(slots, i) })}>
                        {linked ? 'Vom Paar lösen' : 'Mit Übung darüber paaren'}
                      </button>
                    )}
                    <button className="btn btn-danger w-full" onClick={() => update({ slots: relabel(slots.filter((s) => s.id !== slot.id)) })}>Aus dem Tag entfernen</button>
                  </SlotForm>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {choices.length ? (
        <select className="field mt-4" aria-label="Übung hinzufügen" value=""
          onChange={(e) => {
            const slot = newSlot(newId(), exercises.get(e.target.value)!, 'assist', meso?.goal)
            update({ slots: relabel([...slots, slot]) })
            setOpen(slot.id)
          }}>
          <option value="" disabled>+ Übung hinzufügen …</option>
          {choices.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      ) : <p className="mt-4 text-muted">Lege zuerst unter „Übungen“ eine Übung an.</p>}

      {beforeSort ? (
        <button className="btn mt-4 w-full" onClick={() => update({ slots: beforeSort })}>Sortierung rückgängig machen</button>
      ) : slots.length > 1 && (
        <button className="btn mt-4 w-full" onClick={() => {
          update({ slots: sortSlots(slots, exercises) })
          setBeforeSort(slots)
        }}>Reihenfolge vorschlagen</button>
      )}
      <p className="mt-2 text-xs text-muted">Skills, Sprünge, Main, Assist, Isolation, Core, Dehnung: Was Frische braucht, kommt zuerst.</p>

      <button className="btn btn-danger mt-8 w-full" onClick={() => {
        if (!confirm(`„${day.name}“ löschen? Alte Trainings bleiben erhalten.`)) return
        update({ deleted: true })
        navigate(back)
      }}>Tag löschen</button>
    </>
  )
}

type NumberSlotKey = 'sets' | 'repsMin' | 'repsMax' | 'seconds' | 'secondsMax' | 'distanceM' | 'targetRir' | 'targetRirMax' | 'restSec'

function SlotForm({ slot, exercise, meso, onChange, children }: {
  slot: Slot; exercise: Exercise; meso?: Mesocycle; onChange: (c: Partial<Slot>) => void; children: ReactNode
}) {
  const type = exercise.measureType
  const num = (label: string, key: NumberSlotKey, max?: number) => (
    <Labeled label={label}>
      <NumberField label={label} max={max} value={slot[key]}
        onChange={(n) => {
          if (key === 'sets') onChange({ sets: Math.max(1, Math.round(n ?? 1)) })
          else if (key === 'restSec') onChange({ restSec: n ?? 0 })
          else onChange({ [key]: n })
        }} />
    </Labeled>
  )
  return (
    <div className="space-y-4 border-t border-line p-2 pt-4">
      <div className="grid grid-cols-2 gap-4">
        <Labeled label="Rolle">
          <Select label="Rolle" value={slot.role} options={{ main: 'Main', assist: 'Assist' }} onChange={(role) => onChange({ role })} />
        </Labeled>
        {num('Sätze', 'sets', 20)}
        {type === 'skill' && (
          <div className="col-span-2">
            <Labeled label="Gemessen in">
              <Select label="Gemessen in" value={slot.unit ?? 'seconds'} options={{ seconds: 'Sekunden', reps: 'Wiederholungen' }} onChange={(unit) => onChange({ unit })} />
            </Labeled>
          </div>
        )}
        {type === 'distance' ? num('Meter', 'distanceM')
          : usesSeconds(type, slot.unit) ? <>{num('Sekunden von', 'seconds')}{num('Sekunden bis', 'secondsMax')}</>
          : type === 'plyo' ? <>{num('Kontakte von', 'repsMin')}{num('Kontakte bis', 'repsMax')}</>
          : <>{num('Wdh von', 'repsMin')}{num('Wdh bis', 'repsMax')}</>}
        {hasRir(exercise) && <>{num('Ziel-RIR von', 'targetRir', 10)}{num('Ziel-RIR bis (optional)', 'targetRirMax', 10)}</>}
        {num('Pause (Sek.)', 'restSec')}
      </div>
      <Labeled label="Progression">
        <Select<Progression | ''> label="Progression" value={slot.progression ?? ''}
          options={{ '': `Standard (${PROGRESSIONS[schemeOf({ ...slot, progression: undefined }, exercise, meso?.defaultProgression)]})`, ...schemeOptions(type) }}
          onChange={(p) => onChange({ progression: p || undefined })} />
      </Labeled>
      {meso && schemeOf(slot, exercise, meso.defaultProgression) === 'rir' && (
        <p className="text-sm text-muted">Das Ziel-RIR kommt hier aus dem Verlauf des Blocks.</p>
      )}
      {meso && (
        <Labeled label="Trainingsziel">
          <Select<Goal | ''> label="Trainingsziel" value={slot.goal ?? ''} options={{ '': `Wie Block (${GOALS[meso.goal]})`, ...GOALS }}
            onChange={(goal) => onChange({ goal: goal || undefined })} />
        </Labeled>
      )}
      <NoteField label="Notiz zum Plan" value={slot.notes} onChange={(notes) => onChange({ notes })} />
      {children}
    </div>
  )
}
