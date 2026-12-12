import { useState, type FormEvent } from 'react'
import { FactorEditor } from '../components/FactorEditor'
import { useSettings } from '../components/hooks'
import { applyTheme } from '../components/theme'
import { signal, timer } from '../components/timerStore'
import { Header, Labeled, NumberField, Select, Toggle } from '../components/ui'
import { downloadBackup, restoreBackup } from '../db/backupFile'
import { getSettings, saveSettings } from '../db/db'
import { GOALS, type Goal, type GoalPreset, type Level, type Range, type WarmupSchemes } from '../db/types'
import { readBackup, type Backup } from '../logic/backup'
import { formatWarmup, parseWarmup } from '../logic/warmup'

export default function SettingsPage() {
  const s = useSettings()
  return (
    <>
      <Header title="Einstellungen" />
      <div className="space-y-4">
        <section className="card space-y-4">
          <Labeled label="Design">
            <Select label="Design" value={s.theme} options={{ system: 'Wie das Gerät', light: 'Hell', dark: 'Dunkel' }}
              onChange={(theme) => { applyTheme(theme); void saveSettings({ theme }) }} />
          </Labeled>
          <Labeled label="@ in Schnelleingabe und Anzeige bedeutet">
            <Select label="Bedeutung von @" value={s.atMeans} options={{ RIR: 'RIR (Wiederholungen übrig)', RPE: 'RPE (Anstrengung)' }}
              onChange={(atMeans) => saveSettings({ atMeans })} />
          </Labeled>
          <div className="grid grid-cols-2 gap-4">
            <Labeled label="Körpergewicht (kg)">
              <NumberField label="Körpergewicht" value={s.bodyweightKg} onChange={(bodyweightKg) => saveSettings({ bodyweightKg })} />
            </Labeled>
            <Labeled label="Leere Stange (kg)">
              <NumberField label="Leere Stange" value={s.barWeightKg} onChange={(n) => saveSettings({ barWeightKg: n ?? 20 })} />
            </Labeled>
          </div>
        </section>

        <section className="card space-y-2">
          <h2 className="font-semibold">Pausentimer</h2>
          <Toggle label="Nur Vibration, kein Ton" checked={s.vibrateOnly} onChange={(vibrateOnly) => saveSettings({ vibrateOnly })}
            hint="Mit verbundenen Bluetooth-Kopfhörern läuft der Ton automatisch dort." />
          <button className="btn w-full" onClick={signal}>Signal testen</button>
        </section>

        <BackupSection />
        <GoalSection />
        <ProgressSection />
        <PatternSection />

        <details className="card">
          <summary className="font-semibold">Auf dem Handy installieren</summary>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
            <li>Diese Seite auf dem Android-Handy in Chrome öffnen.</li>
            <li>Oben rechts auf die drei Punkte tippen.</li>
            <li>„Zum Startbildschirm hinzufügen“ und dann „Installieren“ wählen.</li>
            <li>Die App ab jetzt über das Symbol auf dem Startbildschirm öffnen.</li>
          </ol>
        </details>
      </div>
    </>
  )
}

function GoalSection() {
  const { goalPresets: all } = useSettings()
  const [goal, setGoal] = useState<Goal>('muscle')
  const [level, setLevel] = useState<Level>('F')
  const preset = all[goal][level]
  const save = (changes: Partial<GoalPreset>) =>
    saveSettings({ goalPresets: { ...all, [goal]: { ...all[goal], [level]: { ...preset, ...changes } } } })
  const fields: [string, 'intensity' | 'sets' | 'rir' | 'frequency'][] = [
    ['Intensität (% 1RM)', 'intensity'], ['Sätze pro Muskel und Mikrozyklus', 'sets'], ['RIR', 'rir'], ['Tage pro Muster und Mikrozyklus', 'frequency'],
  ]
  return (
    <details className="card">
      <summary className="font-semibold">Trainingsziele</summary>
      <div className="mt-4 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Select label="Trainingsziel" value={goal} options={GOALS} onChange={setGoal} />
          <Select label="Level" value={level} options={{ F: 'Fortgeschritten', A: 'Anfänger' }} onChange={setLevel} />
        </div>
        {fields.map(([label, key]) => {
          const [low, high] = preset[key]
          const set = (range: Range) => save({ [key]: range })
          return (
            <fieldset key={`${goal}${level}${key}`}>
              <legend className="mb-1 text-sm text-muted">{label}</legend>
              <div className="flex items-center gap-2">
                <NumberField label={`${label} von`} value={low} onChange={(n) => n !== undefined && set([n, high])} />
                <span className="text-muted">bis</span>
                <NumberField label={`${label} bis`} value={high} onChange={(n) => set([low, n])} />
              </div>
            </fieldset>
          )
        })}
        <p className="text-xs text-muted">„bis“ leer lassen bedeutet: keine Obergrenze. Laufende Blöcke behalten ihren RIR-Verlauf.</p>
      </div>
    </details>
  )
}

function ProgressSection() {
  const s = useSettings()
  const rows: [string, keyof WarmupSchemes][] = [
    ['Hauptübung bis 5 Wdh', 'heavy'], ['Hauptübung über 5 Wdh', 'moderate'], ['Assist, Muskel noch nicht belastet', 'assist'],
  ]
  return (
    <details className="card">
      <summary className="font-semibold">Aufwärmen und Berechnung</summary>
      <div className="mt-4 space-y-4">
        <p className="text-sm text-muted">Aufwärmsätze als Prozent des Arbeitsgewichts × Wdh, z. B. 50x5; 75x3. Leer = keine.</p>
        {rows.map(([label, key]) => (
          <WarmupField key={key} label={label} value={formatWarmup(s.warmupSchemes[key])}
            onSave={(steps) => saveSettings({ warmupSchemes: { ...s.warmupSchemes, [key]: steps } })} />
        ))}
        <Labeled label="Höchste e1RM-Änderung pro Einheit (%)" hint="Dämpft Ausreißer nach einem besonders guten oder schlechten Tag.">
          <NumberField label="Höchste e1RM-Änderung" max={100} value={s.maxE1rmChangePct} onChange={(n) => n && saveSettings({ maxE1rmChangePct: n })} />
        </Labeled>
        <Labeled label="Hinweis ab mehr Sätzen pro Muskel und Einheit">
          <NumberField label="Sätze pro Muskel und Einheit" value={s.maxSetsPerSession} onChange={(n) => n && saveSettings({ maxSetsPerSession: n })} />
        </Labeled>
      </div>
    </details>
  )
}

function WarmupField({ label, value, onSave }: { label: string; value: string; onSave: (steps: WarmupSchemes['heavy']) => void }) {
  const [text, setText] = useState(value)
  const invalid = !parseWarmup(text)
  return (
    <Labeled label={label} hint={invalid ? 'So schreiben: 50x5; 75x3' : undefined}>
      <input className={`field ${invalid ? 'border-danger' : ''}`} aria-invalid={invalid} value={text} onChange={(e) => {
        setText(e.target.value)
        const steps = parseWarmup(e.target.value)
        if (steps) onSave(steps)
      }} />
    </Labeled>
  )
}

function BackupSection() {
  const [backup, setBackup] = useState<Backup | null>(null)
  const [message, setMessage] = useState('')
  const count = (rows: { deleted: boolean }[]) => rows.filter((r) => !r.deleted).length

  async function choose(file?: File) {
    setMessage('')
    setBackup(null)
    if (!file) return
    try {
      setBackup(readBackup(await file.text()))
    } catch (e) {
      setMessage((e as Error).message)
    }
  }

  async function restore() {
    if (!backup || !confirm('Alle jetzigen Daten auf diesem Gerät durch die Datei ersetzen?')) return
    try {
      await restoreBackup(backup)
      timer.stop()
      applyTheme((await getSettings()).theme)
      setBackup(null)
      setMessage('Import fertig.')
    } catch {
      setMessage('Import fehlgeschlagen. Deine bisherigen Daten sind unverändert.')
    }
  }

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">Sicherung</h2>
      <p className="text-sm text-muted">Deine Daten liegen nur auf diesem Gerät. Exportiere sie am besten jede Woche.</p>
      <button className="btn btn-main w-full" onClick={downloadBackup}>Alles exportieren (JSON)</button>
      <label className="btn w-full cursor-pointer focus-within:outline-2 focus-within:outline-accent">
        Sicherung importieren …
        <input type="file" accept=".json,application/json" className="sr-only"
          onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = '' }} />
      </label>
      {message && <p role="status">{message}</p>}
      {backup && (
        <div className="space-y-3 rounded-xl border border-accent p-3">
          <p>
            Sicherung vom {new Date(backup.exportedAt).toLocaleString('de-DE')}: {count(backup.data.exercises)} Übungen,{' '}
            {count(backup.data.dayTemplates)} Tage, {count(backup.data.sessions)} Trainings, {count(backup.data.setEntries)} Sätze.
          </p>
          <p className="text-sm text-muted">Der Import ersetzt alles auf diesem Gerät. Sichere vorher den jetzigen Stand.</p>
          <button className="btn w-full" onClick={downloadBackup}>Jetzigen Stand zuerst sichern</button>
          <button className="btn btn-main w-full" onClick={restore}>Daten ersetzen</button>
          <button className="btn w-full" onClick={() => setBackup(null)}>Abbrechen</button>
        </div>
      )}
    </section>
  )
}

function PatternSection() {
  const { patternDefaultFactors: all } = useSettings()
  const [pattern, setPattern] = useState('')
  const [newPattern, setNewPattern] = useState('')

  async function add(e: FormEvent) {
    e.preventDefault()
    const name = newPattern.trim()
    if (!name) return
    if (!all[name]) await saveSettings({ patternDefaultFactors: { ...all, [name]: {} } })
    setPattern(name)
    setNewPattern('')
  }

  return (
    <details className="card">
      <summary className="font-semibold">Bewegungsmuster und Standardfaktoren</summary>
      <div className="mt-4 space-y-4">
        <p className="text-sm text-muted">Gilt für neue Übungen. Bestehende Übungen ändern sich nicht.</p>
        <select className="field" aria-label="Bewegungsmuster" value={pattern} onChange={(e) => setPattern(e.target.value)}>
          <option value="" disabled>Muster wählen</option>
          {Object.keys(all).map((p) => <option key={p}>{p}</option>)}
        </select>
        {pattern && (
          <FactorEditor key={pattern} value={all[pattern] ?? {}}
            onChange={(factors) => saveSettings({ patternDefaultFactors: { ...all, [pattern]: factors } })} />
        )}
        <form className="flex gap-2" onSubmit={add}>
          <input className="field" aria-label="Neues Bewegungsmuster" placeholder="Neues Muster" value={newPattern} onChange={(e) => setNewPattern(e.target.value)} />
          <button className="btn px-3">Anlegen</button>
        </form>
      </div>
    </details>
  )
}
