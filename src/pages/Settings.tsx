import { useState, type FormEvent } from 'react'
import { FactorEditor } from '../components/FactorEditor'
import { useSettings } from '../components/hooks'
import { applyTheme } from '../components/theme'
import { signal, timer } from '../components/timerStore'
import { Header, Labeled, NumberField, Select, Toggle } from '../components/ui'
import { downloadBackup, restoreBackup } from '../db/backupFile'
import { getSettings, saveSettings } from '../db/db'
import { readBackup, type Backup } from '../logic/backup'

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
