import { describe, expect, it } from 'vitest'
import { installHint, isIos, templateCopyUrl } from './onboarding'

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

describe('installHint', () => {
  const browser = { standalone: false, ios: false, canPrompt: false, dismissed: false }

  it('on iPhone, explains Share → Add to Home Screen', () => {
    expect(installHint({ ...browser, ios: true })).toBe('ios')
  })

  it('elsewhere, offers the button only when the browser can install', () => {
    expect(installHint({ ...browser, canPrompt: true })).toBe('prompt')
    expect(installHint(browser)).toBeNull()
  })

  it('shows nothing once installed or dismissed', () => {
    expect(installHint({ ...browser, ios: true, standalone: true })).toBeNull()
    expect(installHint({ ...browser, canPrompt: true, standalone: true })).toBeNull()
    expect(installHint({ ...browser, ios: true, dismissed: true })).toBeNull()
    expect(installHint({ ...browser, canPrompt: true, dismissed: true })).toBeNull()
  })
})
