// Pure helpers for onboarding new users (#81): the template sheet's link, and when to offer installing
// the app and with which steps (#89). No browser APIs here, so they're tested in plain Node; the components pass in what they read.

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

export function isAndroid(userAgent: string): boolean {
  return /Android/i.test(userAgent)
}

export type InstallPlatform = 'ios' | 'android'

// Whether Today shows the "Install app" button (#89), and whose steps it opens:
// - none once installed (opened from the home screen), or after "Don't show this again" on this device;
// - iPhone / iPad and Android: the steps for that phone;
// - anything else (a computer): no button. It's a phone app, and desktop browsers' menus differ too much.
export function installPlatform(state: { standalone: boolean; ios: boolean; android: boolean; dismissed: boolean }): InstallPlatform | null {
  if (state.standalone || state.dismissed) return null
  if (state.ios) return 'ios'
  if (state.android) return 'android'
  return null
}

// Which phone and browser the steps are for, said above them, so nobody follows the wrong list.
export const INSTALL_FOR: Record<InstallPlatform, string> = {
  ios: 'iPhone or iPad, in Safari',
  android: 'Android, in Chrome',
}

// One part of a step: text, a word in bold (as it's written on screen), or an icon as it looks on screen.
export type StepPart = string | { bold: string } | { icon: 'share' | 'menu' }

// The steps, in one place: Apple and Google move these menus between versions (in some iOS versions Share
// sits behind the ··· button), so a change is a one-line fix here. Check them on a real phone after one.
export const INSTALL_STEPS: Record<InstallPlatform, StepPart[][]> = {
  ios: [
    ['Tap ', { bold: 'Share' }, ' ', { icon: 'share' }, ' in Safari’s toolbar.'],
    ['Tap ', { bold: 'View More' }, '.'],
    ['Tap ', { bold: 'Add to Home Screen' }, ', then ', { bold: 'Add' }, '.'],
    ['Open pl-app from your Home Screen.'],
  ],
  android: [
    ['Tap ', { icon: 'menu' }, ' at the top right of Chrome.'],
    ['Tap ', { bold: 'Add to Home screen' }, '.'],
    ['Tap ', { bold: 'Install' }, '.'],
    ['Open pl-app from your Home screen.'],
  ],
}
