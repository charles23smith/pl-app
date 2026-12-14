// Sign in with Google is a full-page trip (app → server → Google → server → app), not a fetch:
// the browser has to visit Google's own page so the user signs in there, never in our app.
export const GOOGLE_SIGN_IN_URL = '/api/auth/google'

// When Google sign-in fails, the server sends the browser back to /?login_error=<reason>.
const MESSAGES: Record<string, string> = {
  google_cancelled: 'Google sign-in was cancelled.',
  google_failed: "Google sign-in didn't work. Please try again.",
  google_unverified: "Google hasn't verified this email address, so it can't be used here. Log in with your password instead.",
  google_conflict: 'This email is already linked to a different Google account.',
  google_unavailable: "Google sign-in isn't set up on this server yet.",
}

// Reads the reason once and removes it from the address bar, so a refresh doesn't show it again.
// Called once at startup (main.tsx), not inside a component, so it runs exactly once.
export function takeLoginErrorFromUrl(): string | undefined {
  const url = new URL(window.location.href)
  const reason = url.searchParams.get('login_error')
  if (reason === null) return undefined
  url.searchParams.delete('login_error')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  return MESSAGES[reason] ?? MESSAGES.google_failed
}
