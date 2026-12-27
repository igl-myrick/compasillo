import { useEffect, useState } from 'react'
import { playback } from './playback'

/** Often enough to read, far below the frame rate. */
const READOUT_MS = 100

/**
 * The playhead's tick for React: on seeks, starts and stops, and in steps while `live`.
 * Before the piece, in Showcase, it is negative.
 */
export const usePositionTick = (live: boolean): number => {
  const [tick, setTick] = useState(() => playback.positionTick())
  useEffect(() => {
    const update = (): void => {
      setTick(playback.positionTick())
    }
    update()
    const off = playback.subscribe(update)
    const timer = live ? setInterval(update, READOUT_MS) : undefined
    return () => {
      off()
      clearInterval(timer)
    }
  }, [live])
  return tick
}
