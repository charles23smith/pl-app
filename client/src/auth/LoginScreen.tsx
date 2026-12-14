import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/client'
import { login, register, type User } from './authApi'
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
    </main>
  )
}
