import { describe, expect, it } from 'vitest'
import { INSTALL_FOR, INSTALL_STEPS, installPlatform, isAndroid, isIos, templateCopyUrl } from './onboarding'

describe('templateCopyUrl (#81)', () => {
  const copy = 'https://docs.google.com/spreadsheets/d/1AbC-d_9/copy'

  it('turns any link to the sheet into its "Make a copy" link', () => {
    expect(templateCopyUrl('https://docs.google.com/spreadsheets/d/1AbC-d_9/edit?usp=sharing')).toBe(copy)
    expect(templateCopyUrl('https://docs.google.com/spreadsheets/d/1AbC-d_9/edit#gid=0')).toBe(copy)
    expect(templateCopyUrl(' https://docs.google.com/spreadsheets/d/1AbC-d_9 ')).toBe(copy)
    expect(templateCopyUrl(copy)).toBe(copy)
  })

  it('offers no template when the setting is missing or not a Google Sheets link', () => {
    expect(templateCopyUrl(undefined)).toBeNull()
    expect(templateCopyUrl('')).toBeNull()
    expect(templateCopyUrl('https://example.com/spreadsheets/d/1AbC/edit')).toBeNull()
    expect(templateCopyUrl('http://docs.google.com/spreadsheets/d/1AbC/edit')).toBeNull()
    expect(templateCopyUrl('https://docs.google.com/document/d/1AbC/edit')).toBeNull()
  })
})

describe('isIos', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
  const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'

  it('is an iPhone, or an iPad (which says it is a Mac, but has a touch screen)', () => {
    expect(isIos(iphone, 'iPhone', 5)).toBe(true)
    expect(isIos(mac, 'MacIntel', 5)).toBe(true)
  })

  it('is not a Mac without touch, or Android', () => {
    expect(isIos(mac, 'MacIntel', 0)).toBe(false)
    expect(isIos(android, 'Linux armv8l', 5)).toBe(false)
  })
})

describe('isAndroid', () => {
  it('reads Android from the user agent', () => {
    expect(isAndroid('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')).toBe(true)
    expect(isAndroid('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36')).toBe(false)
  })
})

describe('installPlatform (#89)', () => {
  const browser = { standalone: false, ios: false, android: false, dismissed: false }

  it("iPhone and Android get their own steps; a computer gets no button", () => {
    expect(installPlatform({ ...browser, ios: true })).toBe('ios')
    expect(installPlatform({ ...browser, android: true })).toBe('android')
    expect(installPlatform(browser)).toBeNull()
  })

  it('nothing once installed, or after "Don\'t show this again"', () => {
    expect(installPlatform({ ...browser, ios: true, standalone: true })).toBeNull()
    expect(installPlatform({ ...browser, android: true, standalone: true })).toBeNull()
    expect(installPlatform({ ...browser, ios: true, dismissed: true })).toBeNull()
    expect(installPlatform({ ...browser, android: true, dismissed: true })).toBeNull()
  })

  it('says which device the steps are for', () => {
    expect(INSTALL_FOR).toEqual({ ios: 'iPhone or iPad, in Safari', android: 'Android, in Chrome' })
  })

  it('the steps, in order', () => {
    const text = (steps: (typeof INSTALL_STEPS)['ios']) =>
      steps.map((s) => s.map((p) => (typeof p === 'string' ? p : 'bold' in p ? p.bold : `[${p.icon}]`)).join(''))
    expect(text(INSTALL_STEPS.ios)).toEqual([
      'Tap Share [share] in Safari’s toolbar.',
      'Tap View More.',
      'Tap Add to Home Screen, then Add.',
      'Open pl-app from your Home Screen.',
    ])
    expect(text(INSTALL_STEPS.android)).toEqual([
      'Tap [menu] at the top right of Chrome.',
      'Tap Add to Home screen.',
      'Tap Install.',
      'Open pl-app from your Home screen.',
    ])
  })
})
