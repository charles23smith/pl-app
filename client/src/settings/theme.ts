import { colorsFor, type ColorSettings, DEFAULT_SETTINGS, readSettings, THEME_VARIABLES, variablesFor } from './palettes'

// Applying and remembering the color settings (#79). Saved on this device only (localStorage, like the
// Checklist / By lift choice): no account needed, and nothing to send to the server.

const STORAGE_KEY = 'pl-app.colors'

// Storage can throw (private browsing, blocked storage): the app then runs on Default.
export function loadColorSettings(): ColorSettings {
  try {
    return readSettings(localStorage.getItem(STORAGE_KEY))
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveColorSettings(settings: ColorSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // not remembered: the colors still apply until the app is closed
  }
}

// Sets the palette's variables on <html>, where they override index.css for the whole app, the
// logging sheet's <dialog> included (it lives outside #root). Default removes them all.
export function applyColorSettings(settings: ColorSettings): void {
  const root = document.documentElement
  for (const name of THEME_VARIABLES) root.style.removeProperty(name)
  const variables = variablesFor(settings)
  if (variables) for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value)
  root.dataset.palette = settings.palette
  // The phone's status bar and browser bar take the page's background, not index.html's fixed navy (#102)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colorsFor(settings).bg)
}
