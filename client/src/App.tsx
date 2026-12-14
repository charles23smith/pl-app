import { useCallback, useEffect, useState } from 'react'
import './app.css'
import { getMe, logout, type User } from './auth/authApi'
import { LoginScreen } from './auth/LoginScreen'
import { ImportScreen } from './import/ImportScreen'
import { TodayScreen } from './today/TodayScreen'

type AuthState =
  | { status: 'checking' } // asking the server whether the session cookie is still valid
  | { status: 'logged-out'; notice?: string }
  | { status: 'logged-in'; user: User }

// loginError: why a Google sign-in just failed, if it did (shown on the Login screen).
function App({ loginError }: { loginError?: string }) {
  const [auth, setAuth] = useState<AuthState>({ status: 'checking' })
  // Which screen is showing once logged in. Two screens don't need a router (or URL changes) yet.
  const [screen, setScreen] = useState<'today' | 'import'>('today')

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
              <button type="button" className="link-button" onClick={() => setScreen('import')}>
                Import
              </button>
            )}
            <button type="button" className="link-button" onClick={handleSignOut}>
              Sign out
            </button>
          </header>
          {screen === 'import' ? (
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

export default App
