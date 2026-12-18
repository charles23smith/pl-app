// Pure helpers for onboarding new users (#81): the template sheet's link and when to show the install
// hint. No browser APIs here, so they're tested in plain Node; the components pass in what they read.

// The template's address, from the VITE_TEMPLATE_SHEET_URL build setting (docs/deploy.md). Any link to
// the Google Sheet will do (the share link, the edit link): it becomes the /copy link, which opens
// Google's "Make a copy" page, so a new user gets their own copy to fill in. null: not set, or not a
// Google Sheets link, and the app doesn't offer a template.
export function templateCopyUrl(raw: string | undefined): string | null {
  const id = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/.exec(raw?.trim() ?? '')?.[1]
  return id ? `https://docs.google.com/spreadsheets/d/${id}/copy` : null
}

// The privacy note (#81): a plain page (client/public), so it opens before signing in and has an
// address of its own to share.
export const PRIVACY_URL = '/privacy.html'

// iPhone and iPad. iPadOS reports itself as a Mac, so a "Mac" with a touch screen counts too.
export function isIos(userAgent: string, platform: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)
}

export type InstallHint = 'ios' | 'prompt' | null

// Which install hint Today shows:
// - none once installed (opened from the home screen), or after "Not now" on this device;
// - iPhone: how to do it by hand (Share → Add to Home Screen), since Safari never offers it itself;
// - elsewhere, only when the browser has offered to install (Chrome's beforeinstallprompt): a button
//   that opens that offer. A browser that can't install web apps gets nothing.
export function installHint(state: { standalone: boolean; ios: boolean; canPrompt: boolean; dismissed: boolean }): InstallHint {
  if (state.standalone || state.dismissed) return null
  if (state.ios) return 'ios'
  return state.canPrompt ? 'prompt' : null
}
