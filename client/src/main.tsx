import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { takeLoginErrorFromUrl } from './auth/googleSignIn'
import { captureInstallPrompt } from './onboarding/installOffer'
import { applyColorSettings, loadColorSettings } from './settings/theme'

// Before the first render, so the app never flashes the default colors first (#79).
applyColorSettings(loadColorSettings())
// Before the first render: a failed Google sign-in comes back as ?login_error=…
const loginError = takeLoginErrorFromUrl()
// Before the first render too: the browser may offer to install the app at once (#81).
captureInstallPrompt()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App loginError={loginError} />
  </StrictMode>,
)
