import { useCallback, useEffect, useState } from 'react'
import './app.css'
import { getMe, logout, type User } from './auth/authApi'
import { LoginScreen } from './auth/LoginScreen'
import { ImportScreen } from './import/ImportScreen'
import { SettingsScreen } from './settings/SettingsScreen'
import { TodayScreen } from './today/TodayScreen'

type AuthState =
  | { status: 'checking' } // asking the server whether the session cookie is still valid
  | { status: 'logged-out'; notice?: string }
  | { status: 'logged-in'; user: User }

// loginError: why a Google sign-in just failed, if it did (shown on the Login screen).
function App({ loginError }: { loginError?: string }) {
  const [auth, setAuth] = useState<AuthState>({ status: 'checking' })
  // Which screen is showing once logged in. Three screens don't need a router (or URL changes) yet.
  const [screen, setScreen] = useState<'today' | 'import' | 'settings'>('today')

  // On start: a valid session cookie skips the Login screen (works for the installed PWA too).
  // A successful Google sign-in lands here too: the server has already set the session cookie.
  useEffect(() => {
    let cancelled = false
    getMe()
      .then((user) => {
        if (!cancelled) setAuth(user ? { status: 'logged-in', user } : { status: 'logged-out', notice: loginError })
      })
      .catch(() => {
        if (!cancelled) setAuth({ status: 'logged-out', notice: "Can't reach the server. Check your connection." })
      })
    return () => {
      cancelled = true
    }
  }, [loginError])

  // Any later 401 (e.g. the session expired) lands back on the Login screen with an explanation.
  // useCallback keeps the same function between renders, so screens can safely depend on it.
  const handleSessionExpired = useCallback(() => {
    setAuth({ status: 'logged-out', notice: 'Your session has expired. Please log in again.' })
  }, [])

  async function handleSignOut() {
    try {
      await logout() // deletes the session on the server and clears the cookie
    } finally {
      // Even if the request fails, leave the logged-in UI; the next request would get a 401 anyway.
      setAuth({ status: 'logged-out' })
      setScreen('today') // the next person to log in starts on Today
    }
  }

  switch (auth.status) {
    case 'checking':
      return (
        <p className="app-checking" role="status" aria-busy="true">
          Loading…
        </p>
      )
    case 'logged-out':
      return (
        <LoginScreen notice={auth.notice} onLoggedIn={(user) => setAuth({ status: 'logged-in', user })} />
      )
    case 'logged-in':
      return (
        <>
          <header className="app-bar">
            <span className="app-bar__user">{auth.user.email}</span>
            {screen === 'today' && (
              <>
                <button type="button" className="link-button" onClick={() => setScreen('import')}>
                  Import
                </button>
                {/* An icon, so the header still fits a 320px phone; named for screen readers (#79) */}
                <button type="button" className="link-button app-bar__settings" aria-label="Settings" onClick={() => setScreen('settings')}>
                  <GearIcon />
                </button>
              </>
            )}
            <button type="button" className="link-button" onClick={handleSignOut}>
              Sign out
            </button>
          </header>
          {screen === 'settings' ? (
            <SettingsScreen onBack={() => setScreen('today')} />
          ) : screen === 'import' ? (
            <ImportScreen
              onBack={() => setScreen('today')}
              onImported={() => setScreen('today')} // Today loads the new program: it's now the newest
              onUnauthorized={handleSessionExpired}
            />
          ) : (
            <TodayScreen onUnauthorized={handleSessionExpired} onImport={() => setScreen('import')} />
          )}
        </>
      )
  }
}

// A gear, the usual sign for settings.
function GearIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default App
