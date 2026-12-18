import { describe, expect, it } from 'vitest'
import { readGesture, shouldClose } from './swipeToClose'

describe('readGesture: whose move it is (#100)', () => {
  it('too small to tell under 8px', () => {
    expect(readGesture(3, 7)).toBe('undecided')
    expect(readGesture(-7, -7)).toBe('undecided')
  })
  it('down, more than sideways: the sheet drags', () => {
    expect(readGesture(0, 10)).toBe('drag')
    expect(readGesture(-6, 9)).toBe('drag')
  })
  it("up (scrolling the content), sideways (the chips) or diagonal: the browser's", () => {
    expect(readGesture(0, -10)).toBe('other')
    expect(readGesture(20, 4)).toBe('other')
    expect(readGesture(10, 10)).toBe('other')
  })
})

describe('shouldClose: on letting go', () => {
  it('past a third of the sheet closes; less springs back', () => {
    expect(shouldClose(201, 600, 0)).toBe(true)
    expect(shouldClose(199, 600, 0)).toBe(false)
  })
  it('a flick down closes from a short drag, but not a twitch', () => {
    expect(shouldClose(40, 600, 0.8)).toBe(true)
    expect(shouldClose(10, 600, 0.8)).toBe(false)
    expect(shouldClose(40, 600, 0.3)).toBe(false)
  })
})
