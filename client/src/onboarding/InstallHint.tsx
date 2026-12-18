import { useState, useSyncExternalStore } from 'react'
import { canInstall, showInstallOffer, subscribeToInstallOffer } from './installOffer'
import { installHint, isIos } from './onboarding'
import './onboarding.css'

// A card on Today that explains how to install the app (#81), only while it's open in a browser tab.

const STORAGE_KEY = 'pl-app.install-hint-dismissed'

// localStorage can throw (private browsing): the card then just comes back next time.
function readDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

// Opened from the home screen: no browser around it. navigator.standalone is iPhone's own flag.
function isStandalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

export function InstallHint() {
  const canPrompt = useSyncExternalStore(subscribeToInstallOffer, canInstall)
  const [dismissed, setDismissed] = useState(readDismissed)
  const hint = installHint({
    standalone: isStandalone(),
    ios: isIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
    canPrompt,
    dismissed,
  })
  if (!hint) return null

  function dismiss() {
    setDismissed(true)
    try {
      localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      // not remembered: the card is hidden until the app is opened again
    }
  }

  return (
    <aside className="install-hint" aria-label="Install pl-app">
      {hint === 'ios' ? (
        <p>
          Install pl-app: tap Share <ShareIcon /> then <strong>Add to Home Screen</strong>.
        </p>
      ) : (
        <p>Install pl-app on this device, to open it like an app.</p>
      )}
      <div className="install-hint__actions">
        {hint === 'prompt' && (
          <button type="button" className="button" onClick={() => void showInstallOffer()}>
            Install app
          </button>
        )}
        <button type="button" className="link-button" onClick={dismiss}>
          Not now
        </button>
      </div>
    </aside>
  )
}

// Safari's Share icon (a box with an arrow up), so it's easy to spot in the toolbar.
function ShareIcon() {
  return (
    <svg className="install-hint__share" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 3v12M7.5 7.5 12 3l4.5 4.5M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
