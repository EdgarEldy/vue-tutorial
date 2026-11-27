import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from './auth'

function createToken(exp = Math.floor(Date.now() / 1000) + 3600): string {
  const payload = {
    sub: 'alex',
    roles: ['ADMIN'],
    permissions: ['PRODUCT:READ'],
    exp,
  }
  const encodedPayload = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')

  return `header.${encodedPayload}.signature`
}

describe('auth store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('decodes and persists a valid token when setting the session', () => {
    const store = useAuthStore()
    const token = createToken()

    store.setToken(token)

    expect(store.token).toBe(token)
    expect(store.claims?.sub).toBe('alex')
    expect(store.isAuthenticated).toBe(true)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(token)
  })

  it('clears session state and localStorage when clearing the token', () => {
    const store = useAuthStore()
    store.setToken(createToken())

    store.clearToken()

    expect(store.token).toBeNull()
    expect(store.claims).toBeNull()
    expect(store.isAuthenticated).toBe(false)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
  })

  it('does not authenticate an expired token', () => {
    const store = useAuthStore()

    store.setToken(createToken(Math.floor(Date.now() / 1000) - 1))

    expect(store.isAuthenticated).toBe(false)
    expect(store.token).toBeNull()
  })

  it('invalidates an already-read session and its claims when the token expires', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const store = useAuthStore()
    store.setToken(createToken(Math.floor(Date.now() / 1000) + 2))
    expect(store.isAuthenticated).toBe(true)
    expect(store.hasRole('ADMIN')).toBe(true)

    vi.advanceTimersByTime(2000)

    expect(store.isAuthenticated).toBe(false)
    expect(store.hasRole('ADMIN')).toBe(false)
    expect(store.hasPermission('PRODUCT:READ')).toBe(false)
    expect(store.token).toBeNull()
  })

  it('checks roles against the decoded claims', () => {
    const store = useAuthStore()
    store.setToken(createToken())

    expect(store.hasRole('ADMIN')).toBe(true)
    expect(store.hasRole('CUSTOMER')).toBe(false)
  })

  it('checks permissions against the decoded claims', () => {
    const store = useAuthStore()
    store.setToken(createToken())

    expect(store.hasPermission('PRODUCT:READ')).toBe(true)
    expect(store.hasPermission('PRODUCT:DELETE')).toBe(false)
  })
})
