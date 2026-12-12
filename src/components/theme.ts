import type { Settings } from '../db/types'

const KEY = 'theme'
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

export function applyTheme(theme: Settings['theme']) {
  localStorage.setItem(KEY, theme)
  document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && systemDark.matches))
}

/** Vor dem ersten Anzeigen, damit nichts aufblitzt. */
export const applyStoredTheme = () => applyTheme((localStorage.getItem(KEY) as Settings['theme'] | null) ?? 'system')

systemDark.addEventListener('change', applyStoredTheme)
