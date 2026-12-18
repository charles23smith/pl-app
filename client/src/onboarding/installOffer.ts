// Chrome's offer to install the app (#81), caught as soon as the page loads and kept until the
// install sheet's "Install now" asks for it (#89). A module of its own, outside React: the browser can fire
// beforeinstallprompt before anything is drawn, and only once.

// Chrome's install offer. Not in TypeScript's DOM types: it's Chromium-only.
type InstallPromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let offer: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())

// Called once at startup (main.tsx).
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault() // no automatic banner: the install sheet offers it, and "Don't show this again" is respected
    offer = event as InstallPromptEvent
    changed()
  })
  window.addEventListener('appinstalled', () => {
    offer = null
    changed()
  })
}

export function subscribeToInstallOffer(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const canInstall = () => offer !== null

// Opens the browser's own install dialog. Accepted: appinstalled follows, and from then on the app opens
// installed. Declined: Chrome may offer again later (a new beforeinstallprompt), and "Install now" comes back.
export async function showInstallOffer() {
  const current = offer
  if (!current) return
  offer = null // an offer can only be shown once
  changed()
  await current.prompt()
  await current.userChoice
}
