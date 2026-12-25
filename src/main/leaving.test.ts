import { describe, expect, it } from 'vitest'
import { createLeaving } from './leaving'

/** One window on a platform that keeps running without windows, as macOS does. */
const setup = (dirty = true) => {
  const app = { dirty, asked: 0, open: true, quit: false }
  const leaving = createLeaving({
    closeWindow: () => {
      close()
    },
    quit: () => {
      app.quit = true
    },
  })
  const openWindow = (): void => {
    app.open = true
    leaving.windowOpened({
      isDirty: () => app.dirty,
      ask: () => {
        app.asked += 1
      },
    })
  }
  /** The window's close button, or the close that quitting starts. */
  const close = (): void => {
    const event = {
      held: false,
      preventDefault: () => {
        event.held = true
      },
    }
    leaving.closing(event)
    if (!event.held) app.open = false
  }
  /** Quit in the menu: Electron says so first, then closes the window. */
  const quit = (): void => {
    leaving.quitting()
    close()
  }
  openWindow()
  return { app, leaving, openWindow, close, quit }
}

describe('closing the window', () => {
  it('closes at once with nothing unsaved', () => {
    const { app, close } = setup(false)
    close()
    expect(app).toMatchObject({ open: false, asked: 0 })
  })

  it('waits for the answer, and asks once even for two closes', () => {
    const { app, close } = setup()
    close()
    close()
    expect(app).toMatchObject({ open: true, asked: 1 })
  })

  it('closes after Don’t Save without quitting the app', () => {
    const { app, leaving, close } = setup()
    close()
    leaving.answered('discard')
    leaving.confirmed()
    expect(app).toMatchObject({ open: false, quit: false })
  })

  it('asks again on the next close after Cancel', () => {
    const { app, leaving, close } = setup()
    close()
    leaving.answered('cancel')
    expect(app.open).toBe(true)
    close()
    expect(app.asked).toBe(2)
  })

  it('a new window asks about its own unsaved changes', () => {
    const { app, leaving, openWindow, close } = setup()
    close()
    leaving.answered('discard')
    leaving.confirmed()
    openWindow()
    close()
    expect(app).toMatchObject({ open: true, asked: 2 })
  })
})

describe('quitting', () => {
  it('goes on after Save and after Don’t Save', () => {
    const saved = setup()
    saved.quit()
    saved.leaving.answered('save')
    saved.leaving.saveFinished(true)
    saved.leaving.confirmed()
    expect(saved.app).toMatchObject({ open: false, quit: true })

    const discarded = setup()
    discarded.quit()
    discarded.leaving.answered('discard')
    discarded.leaving.confirmed()
    expect(discarded.app).toMatchObject({ open: false, quit: true })
  })

  it('is dropped by Cancel: closing the window later leaves the app running', () => {
    const { app, leaving, close, quit } = setup()
    quit()
    leaving.answered('cancel')
    close()
    leaving.answered('discard')
    leaving.confirmed()
    expect(app).toMatchObject({ open: false, quit: false })
  })

  it('is dropped when the save it led to is canceled or fails', () => {
    const { app, leaving, close, quit } = setup()
    quit()
    leaving.answered('save')
    leaving.saveFinished(false)
    expect(app.open).toBe(true)
    close()
    leaving.answered('discard')
    leaving.confirmed()
    expect(app).toMatchObject({ open: false, quit: false })
  })

  it('survives a failed save that was already running when the user quit', () => {
    const { app, leaving, quit } = setup()
    quit()
    leaving.saveFinished(false)
    leaving.answered('discard')
    leaving.confirmed()
    expect(app.quit).toBe(true)
  })
})
