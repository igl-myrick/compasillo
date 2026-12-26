// A fake 2D context for node tests: it records every method call and property set,
// and has no DOM behind it, so a renderer that reads the DOM fails loudly.
import type { DrawContext } from '../renderer'

export type RecordedCall = { op: string; args: unknown[] }

export type RecordingContext = DrawContext & { calls: RecordedCall[] }

const METHODS = [
  'setTransform',
  'clearRect',
  'fillRect',
  'fillText',
  'beginPath',
  'moveTo',
  'lineTo',
  'stroke',
  'save',
  'restore',
  'rect',
  'roundRect',
  'fill',
  'strokeRect',
  'setLineDash',
  'clip',
  'translate',
  'scale',
] as const

const PROPERTIES = [
  'fillStyle',
  'strokeStyle',
  'lineWidth',
  'font',
  'globalAlpha',
  'textBaseline',
  'textAlign',
] as const

export const createRecordingContext = (): RecordingContext => {
  const calls: RecordedCall[] = []
  const values: Record<string, unknown> = {}
  const ctx: Record<string, unknown> = { calls }
  for (const op of METHODS) {
    ctx[op] = (...args: unknown[]) => {
      calls.push({ op, args })
    }
  }
  for (const op of ['createLinearGradient', 'createRadialGradient']) {
    ctx[op] = (...args: unknown[]) => {
      calls.push({ op, args })
      return {
        addColorStop: (...stop: unknown[]) => {
          calls.push({ op: 'addColorStop', args: stop })
        },
      }
    }
  }
  // A fixed 6px per character stands in for real text metrics.
  ctx['measureText'] = (text: string) => {
    calls.push({ op: 'measureText', args: [text] })
    return { width: Array.from(text).length * 6 }
  }
  for (const prop of PROPERTIES) {
    Object.defineProperty(ctx, prop, {
      get: () => values[prop],
      set: (v: unknown) => {
        values[prop] = v
        calls.push({ op: `set:${prop}`, args: [v] })
      },
    })
  }
  return ctx as unknown as RecordingContext
}

/** Node has no Path2D; tests stub it with this to see which path a glyph fill used. */
export class FakePath2D {
  constructor(readonly d: string) {}
}
