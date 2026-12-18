import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/client'
import { login, register, type User } from './authApi'
import { PRIVACY_URL } from '../onboarding/onboarding'
import { GOOGLE_SIGN_IN_URL } from './googleSignIn'
import './login.css'

type Mode = 'login' | 'register'

const COPY = {
  login: { title: 'Log in', submit: 'Log in', busy: 'Logging in…', switchText: 'New here?', switchTo: 'Create an account' },
  register: { title: 'Create account', submit: 'Create account', busy: 'Creating account…', switchText: 'Already have an account?', switchTo: 'Log in' },
} as const

// One form for both modes: same fields, only the endpoint and wording change.
export function LoginScreen({ onLoggedIn, notice }: { onLoggedIn: (user: User) => void; notice?: string }) {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copy = COPY[mode]

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // a <form> handles Enter-to-submit; we stop the full page reload
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const user = mode === 'login' ? await login(email, password) : await register(email, password)
      onLoggedIn(user)
    } catch (err) {
      // The server's messages are already user-friendly ("Invalid email or password", "…already exists").
      setError(err instanceof ApiError ? err.message : "Can't reach the server. Check your connection.")
      setSubmitting(false)
    }
  }

  function switchMode() {
    setMode(mode === 'login' ? 'register' : 'login')
    setError(null)
  }

  return (
    <main className="login">
      <div className="login__brand" aria-hidden="true">
        <img src="/favicon.svg" alt="" width={56} height={56} />
      </div>
      <h1>{copy.title}</h1>
      {notice && !error && <p className="login__notice">{notice}</p>}

      {/* A link, not a fetch: signing in happens on Google's own page (see googleSignIn.ts). */}
      <a className="login__google" href={GOOGLE_SIGN_IN_URL}>
        <GoogleLogo />
        Continue with Google
      </a>
      <p className="login__why">To import your program from Google Sheets and write your results back.</p>
      <p className="login__divider">
        <span>or</span>
      </p>

      <form className="login__form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email" // lets password managers fill it
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          // current-password for login, new-password for sign-up: tells the password manager
          // whether to fill a saved password or offer to generate/save a new one.
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          required
          aria-describedby={mode === 'register' ? 'password-hint' : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {mode === 'register' && (
          <p id="password-hint" className="login__hint">
            At least 8 characters.
          </p>
        )}

        {error && (
          <p className="login__error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="button login__submit" disabled={submitting}>
          {submitting ? copy.busy : copy.submit}
        </button>
      </form>

      <p className="login__switch">
        {copy.switchText}{' '}
        <button type="button" className="link-button" onClick={switchMode} disabled={submitting}>
          {copy.switchTo}
        </button>
      </p>
      {/* A quiet footer (#88): the page says what it's about once it opens */}
      <footer className="login__privacy">
        <a className="text-link" href={PRIVACY_URL}>
          Privacy
        </a>
      </footer>
    </main>
  )
}

// Google's "G" mark, as their sign-in button guidelines ask for (decorative: the text says Google).
function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}
