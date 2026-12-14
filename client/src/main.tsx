import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { takeLoginErrorFromUrl } from './auth/googleSignIn'

// Before the first render: a failed Google sign-in comes back as ?login_error=…
const loginError = takeLoginErrorFromUrl()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App loginError={loginError} />
  </StrictMode>,
)
