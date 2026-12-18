import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import '../today/set-sheet.css' // the same bottom sheet as the logging sheet
import { useSwipeToClose } from '../today/swipeToClose'
import { canInstall, showInstallOffer, subscribeToInstallOffer } from './installOffer'
import { INSTALL_FOR, INSTALL_STEPS, installPlatform, type InstallPlatform, isAndroid, isIos, type StepPart } from './onboarding'
import './onboarding.css'

// "Install app" on Today (#89): a button that opens the steps for this phone, only while the app is open
// in a browser tab. Replaces the one-line card from #81, which wrapped awkwardly and skipped a step.

// Same key as #81's "Not now", so a card dismissed before stays dismissed.
const STORAGE_KEY = 'pl-app.install-hint-dismissed'

// localStorage can throw (private browsing): the button then just comes back next time.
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

export function InstallButton() {
  const canPrompt = useSyncExternalStore(subscribeToInstallOffer, canInstall)
  const [dismissed, setDismissed] = useState(readDismissed)
  const [open, setOpen] = useState(false)
  const platform = installPlatform({
    standalone: isStandalone(),
    ios: isIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
    android: isAndroid(navigator.userAgent),
    dismissed,
  })
  if (!platform) return null

  function dismiss() {
    setDismissed(true)
    try {
      localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      // not remembered: the button is hidden until the app is opened again
    }
  }

  return (
    <div className="install-bar">
      {/* Outlined, not filled: the page's main action stays the only filled button */}
      <button type="button" className="install-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <DownloadIcon />
        Install app
      </button>
      {open && (
        <InstallSheet platform={platform} canPrompt={platform === 'android' && canPrompt} onDismiss={dismiss} onClose={() => setOpen(false)} />
      )}
    </div>
  )
}

// The steps for this phone, in a bottom sheet. Closes with ✕, Escape, a tap outside (native <dialog>), or a
// swipe down (#100).
function InstallSheet({
  platform,
  canPrompt,
  onDismiss,
  onClose,
}: {
  platform: InstallPlatform
  canPrompt: boolean // Chrome has offered to install: "Install now" opens its dialog
  onDismiss: () => void
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => dialogRef.current?.showModal(), [])
  useSwipeToClose(dialogRef)
  const close = () => dialogRef.current?.close()

  function installNow() {
    void showInstallOffer() // first, while this is still the tap: Chrome only opens its dialog from one
    close()
  }

  return (
    <dialog
      ref={dialogRef}
      className="set-sheet install-sheet"
      aria-labelledby="install-sheet-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) close() // tap outside the sheet
      }}
    >
      <div className="set-sheet__body">
        <div className="set-sheet__grabber" aria-hidden="true" data-swipe-handle />
        <div className="install-sheet__head" data-swipe-handle>
          <h2 id="install-sheet-title">Install pl-app</h2>
          <button type="button" className="link-button install-sheet__close" aria-label="Close" onClick={close}>
            ✕
          </button>
        </div>
        <p className="install-sheet__lead">It opens full screen from your Home Screen, like any app.</p>

        {canPrompt && (
          <button type="button" className="button install-sheet__now" onClick={installNow}>
            Install now
          </button>
        )}
        <p className="install-sheet__for">
          {canPrompt ? 'Or by hand, on' : 'On'} {INSTALL_FOR[platform]}:
        </p>
        <ol className="install-sheet__steps">
          {INSTALL_STEPS[platform].map((step, i) => (
            <li key={i}>{step.map(renderPart)}</li>
          ))}
        </ol>

        <button
          type="button"
          className="link-button install-sheet__dismiss"
          onClick={() => {
            onDismiss()
            close()
          }}
        >
          Don’t show this again
        </button>
      </div>
    </dialog>
  )
}

function renderPart(part: StepPart, i: number) {
  if (typeof part === 'string') return part
  if ('bold' in part) return <strong key={i}>{part.bold}</strong>
  return part.icon === 'share' ? <ShareIcon key={i} /> : <MenuIcon key={i} />
}

// Safari's Share icon (a box with an arrow up), as it looks in the toolbar.
function ShareIcon() {
  return (
    <svg className="install-sheet__icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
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

// Chrome's menu button (three dots, stacked). Read out as "the menu".
function MenuIcon() {
  return (
    <span className="install-sheet__menu">
      <svg className="install-sheet__icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="5" r="2" fill="currentColor" />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
        <circle cx="12" cy="19" r="2" fill="currentColor" />
      </svg>
      <span className="visually-hidden">the menu (⋮)</span>
    </span>
  )
}

// An arrow into a tray: "put it on this device".
function DownloadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
