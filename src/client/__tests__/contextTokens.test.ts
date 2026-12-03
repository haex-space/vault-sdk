import { describe, it, expect, vi } from 'vitest'
import { processEvent } from '../events'
import { HAEXTENSION_EVENTS } from '../../events'
import type { ApplicationContext, HaexHubEvent } from '../../types'

function contextEvent(context: ApplicationContext): HaexHubEvent {
  return {
    type: HAEXTENSION_EVENTS.CONTEXT_CHANGED,
    data: { context },
    timestamp: 0,
  } as unknown as HaexHubEvent
}

function handle(event: HaexHubEvent) {
  const onContextChanged = vi.fn()
  processEvent(event, () => {}, new Map(), onContextChanged, () => {})
  return onContextChanged
}

const base = { theme: 'dark', locale: 'en', platform: 'linux', deviceId: 'd1' } as const

describe('ApplicationContext.tokens', () => {
  it('a context-changed event hands the whole context on, tokens included', () => {
    const context: ApplicationContext = {
      ...base,
      tokens: { '--primary': 'oklch(0.628 0.137 237)', '--hover': 'oklch(0.97 0.006 240)' },
    }
    const handler = handle(contextEvent(context))
    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledWith(context)
  })

  it('a context without tokens is valid and stays without them', () => {
    const context: ApplicationContext = { ...base }
    const handler = handle(contextEvent(context))
    expect(handler.mock.calls[0]![0]).toEqual(context)
    expect('tokens' in handler.mock.calls[0]![0]).toBe(false)
  })

  it('an empty map is handed on as it is', () => {
    const handler = handle(contextEvent({ ...base, tokens: {} }))
    expect(handler.mock.calls[0]![0].tokens).toEqual({})
  })

  it('tokens is a flat map of strings', () => {
    // @ts-expect-error a value that is not a string is refused by the type
    const bad: ApplicationContext = { ...base, tokens: { '--primary': 1 } }
    expect(bad).toBeDefined()
  })
})
