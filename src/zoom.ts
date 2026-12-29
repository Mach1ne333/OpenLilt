// A normal detent is one size step. Precision wheels send many small pixel
// deltas, so respond to the first movement and collect the rest of the burst.
export function wheelZoom(step: (action: 'zoomIn' | 'zoomOut') => void) {
  let direction = 0
  let lastTime = -Infinity
  let pixels = 0
  return (event: WheelEvent) => {
    if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) {
      direction = 0
      return
    }
    if (event.defaultPrevented || !event.deltaY) return
    // Also suppress scrolling and Chromium's page zoom at the size limits.
    event.preventDefault()
    const next = Math.sign(event.deltaY)
    const continuing = next === direction && event.timeStamp - lastTime < 180
    direction = next
    lastTime = event.timeStamp
    if (continuing && event.deltaMode === WheelEvent.DOM_DELTA_PIXEL) {
      pixels += Math.abs(event.deltaY)
      if (pixels < 32) return
    }
    pixels = 0
    step(next < 0 ? 'zoomIn' : 'zoomOut')
  }
}
