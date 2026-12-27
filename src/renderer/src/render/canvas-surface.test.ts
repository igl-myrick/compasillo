import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCanvasSurface } from './canvas-surface'
import { createRecordingContext } from './testing/recording-context'

describe('createCanvasSurface', () => {
  let observed: (() => void) | null = null
  let ratioChanged: (() => void) | null = null
  const disconnect = vi.fn()
  const cancelFrame = vi.fn()
  const requestFrame = vi.fn(() => 7)

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          observed = cb
        }
        observe = vi.fn()
        disconnect = disconnect
      },
    )
    vi.stubGlobal('window', {
      devicePixelRatio: 1,
      matchMedia: () => ({
        addEventListener: (_: string, cb: () => void) => {
          ratioChanged = cb
        },
        removeEventListener: () => {
          ratioChanged = null
        },
      }),
    })
    vi.stubGlobal('document', { fonts: { ready: new Promise(() => undefined) } })
    vi.stubGlobal('requestAnimationFrame', requestFrame)
    vi.stubGlobal('cancelAnimationFrame', cancelFrame)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const setup = () => {
    const log: string[] = []
    const canvas = {
      clientWidth: 300,
      clientHeight: 200,
      width: 0,
      height: 0,
      getContext: () => createRecordingContext(),
    }
    const surface = createCanvasSurface(canvas as unknown as HTMLCanvasElement, {
      draw: () => log.push('draw'),
      onResize: (size) => log.push(`resize ${String(size.width)}x${String(size.height)}`),
    })
    return { log, canvas, surface }
  }

  it('draws right after a resize, without waiting for a frame', () => {
    const { log, canvas } = setup()
    log.length = 0
    canvas.clientWidth = 500
    observed?.()
    expect(log).toEqual(['resize 500x200', 'draw'])
    expect(requestFrame).not.toHaveBeenCalled()
  })

  it('sizes the canvas in device pixels and follows a changed pixel ratio', () => {
    const { canvas } = setup()
    expect([canvas.width, canvas.height]).toEqual([300, 200])
    window.devicePixelRatio = 2
    ratioChanged?.()
    expect([canvas.width, canvas.height]).toEqual([600, 400])
  })

  it('stops watching and drawing when disposed', () => {
    const { surface } = setup()
    surface.invalidate()
    surface.dispose()
    expect(disconnect).toHaveBeenCalled()
    expect(cancelFrame).toHaveBeenCalledWith(7)
    expect(ratioChanged).toBeNull()
  })
})
