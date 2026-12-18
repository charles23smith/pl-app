import { type RefObject, useEffect } from 'react'

// Swipe down to close a bottom sheet (#100). The grabber says the sheet can be dragged down, so it can: the
// sheet follows the finger, and let go past a third of its height (or flicked down) it slides away and
// closes the way Cancel does (dialog.close(), nothing saved). Otherwise it springs back.
// Touch only, apart from the grabber, which a mouse can drag too.

const SLOP = 8 // px a finger moves before it counts as a drag, or as a scroll
export const CLOSE_FRACTION = 1 / 3 // of the sheet's height
export const FLICK_SPEED = 0.5 // px per ms, downward

// What a move so far is: too small to tell yet, the sheet's drag (down, more than sideways), or the
// browser's (scrolling the content up, the chips sideways).
export function readGesture(dx: number, dy: number): 'undecided' | 'drag' | 'other' {
  if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return 'undecided'
  return dy > Math.abs(dx) ? 'drag' : 'other'
}

// Let go: close past a third of the sheet, or on a flick down that's more than a twitch.
export function shouldClose(dy: number, height: number, speed: number): boolean {
  return dy > height * CLOSE_FRACTION || (speed > FLICK_SPEED && dy > SLOP * 2)
}

// Things with their own job for the finger: never the start of a drag. The chips row scrolls sideways.
const OWN_GESTURE = 'input, textarea, select, button, a, label, [contenteditable], .weight-picker__chips'

// Where a drag may start: on the handle (grabber, heading: marked data-swipe-handle) always; elsewhere
// only with the sheet scrolled to the top, so a swipe down on scrolled content still scrolls it. Not
// while something saves (marked data-saving), so a save isn't cut off. A mouse only on the grabber.
export function canStartDrag(target: Element, dialog: HTMLElement, mouse: boolean): boolean {
  if (target === dialog || !dialog.contains(target) || target.closest(OWN_GESTURE)) return false
  if (dialog.querySelector('[data-saving]')) return false
  if (mouse) return target.closest('.set-sheet__grabber') !== null
  return target.closest('[data-swipe-handle]') !== null || dialog.scrollTop <= 0
}

export function useSwipeToClose(dialogRef: RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    let start: { x: number; y: number } | null = null
    let dragging = false
    let closing = false
    let samples: { y: number; t: number }[] = [] // the last 100ms of the drag, for the flick speed
    let suppressClick = false

    const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
    const place = (offset: number, animate: boolean) => {
      dialog.style.transition = animate && !reducedMotion() ? 'transform 0.2s ease-out' : ''
      dialog.style.transform = offset > 0 ? `translateY(${offset}px)` : ''
      // The backdrop fades as the sheet goes (index.css: ::backdrop reads --sheet-backdrop)
      dialog.style.setProperty('--sheet-backdrop', String(Math.max(0, 1 - offset / dialog.offsetHeight)))
    }

    const begin = (x: number, y: number, target: EventTarget | null, mouse: boolean) => {
      start = !closing && target instanceof Element && canStartDrag(target, dialog, mouse) ? { x, y } : null
      dragging = false
      samples = [{ y, t: performance.now() }]
      return start !== null
    }

    // true: this move is the sheet's, so the browser mustn't scroll with it
    const move = (x: number, y: number): boolean => {
      if (!start) return false
      const dy = y - start.y
      if (!dragging) {
        const gesture = readGesture(x - start.x, dy)
        if (gesture === 'other') {
          start = null // the browser's: let it scroll
          return false
        }
        if (gesture === 'undecided') return dy > 0 // a start down: keep the browser from taking it
        dragging = true
      }
      const now = performance.now()
      samples = [...samples.filter((s) => now - s.t < 100), { y, t: now }]
      place(Math.max(0, dy), false)
      return true
    }

    const end = (y: number | null) => {
      if (!start) return
      const dy = y === null ? 0 : Math.max(0, y - start.y)
      const was = dragging
      start = null
      dragging = false
      if (!was) return
      const first = samples[0]
      const last = samples[samples.length - 1]
      const speed = last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0
      if (y === null || !shouldClose(dy, dialog.offsetHeight, speed)) {
        place(0, true) // spring back
        return
      }
      closing = true
      if (reducedMotion()) {
        dialog.close()
        return
      }
      place(dialog.offsetHeight, true) // slide out of view, then close
      setTimeout(() => dialog.close(), 200)
    }

    const lastY = { value: 0 }
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return end(null) // a second finger: not a swipe
      lastY.value = e.touches[0].clientY
      begin(e.touches[0].clientX, e.touches[0].clientY, e.target, false)
    }
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0]
      lastY.value = t.clientY
      if (move(t.clientX, t.clientY) && e.cancelable) e.preventDefault()
    }
    const onTouchEnd = () => end(lastY.value)
    const onTouchCancel = () => end(null)

    // The grabber with a mouse (desktop). Moves are followed on the window, so the drag doesn't stop
    // when the pointer gets ahead of the sheet.
    const onMouseMove = (e: PointerEvent) => move(e.clientX, e.clientY)
    const onMouseUp = (e: PointerEvent) => {
      window.removeEventListener('pointermove', onMouseMove)
      window.removeEventListener('pointerup', onMouseUp)
      if (dragging) suppressClick = true // the click after a drag isn't a tap on the backdrop
      setTimeout(() => (suppressClick = false))
      end(e.clientY)
    }
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !begin(e.clientX, e.clientY, e.target, true)) return
      e.preventDefault() // no text selection while dragging
      window.addEventListener('pointermove', onMouseMove)
      window.addEventListener('pointerup', onMouseUp)
    }
    const onClickCapture = (e: MouseEvent) => {
      if (!suppressClick) return
      suppressClick = false
      e.stopPropagation()
    }

    dialog.addEventListener('touchstart', onTouchStart, { passive: true })
    dialog.addEventListener('touchmove', onTouchMove, { passive: false }) // must be able to stop the scroll
    dialog.addEventListener('touchend', onTouchEnd)
    dialog.addEventListener('touchcancel', onTouchCancel)
    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('click', onClickCapture, true)
    return () => {
      dialog.removeEventListener('touchstart', onTouchStart)
      dialog.removeEventListener('touchmove', onTouchMove)
      dialog.removeEventListener('touchend', onTouchEnd)
      dialog.removeEventListener('touchcancel', onTouchCancel)
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('click', onClickCapture, true)
      window.removeEventListener('pointermove', onMouseMove)
      window.removeEventListener('pointerup', onMouseUp)
    }
  }, [dialogRef])
}
