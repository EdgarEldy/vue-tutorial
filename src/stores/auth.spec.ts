import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { api } from '@/plugins/axios'
import { useAuthStore } from './auth'

function createToken(exp = Math.floor(Date.now() / 1000) + 3600): string {
  const payload = {
    sub: 'alex',
    jti: 'session',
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
    window.sessionStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.sessionStorage.clear()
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

  it('restores a tab-scoped session without making it persistent', () => {
    const token = createToken()
    const store = useAuthStore()
    store.setToken(token, false)
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBe(token)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()

    setActivePinia(createPinia())
    const restored = useAuthStore()
    restored.restoreSession()

    expect(restored.token).toBe(token)
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBe(token)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
    restored.clearToken()
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBeNull()
  })

  it('removes credentials from the other storage when changing persistence', () => {
    const store = useAuthStore()
    const token = createToken()

    store.setToken(token, true)
    store.setToken(token, false)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBe(token)
    store.setToken(token, true)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(token)
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBeNull()
    store.clearToken()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBeNull()
  })

  it('clears the storage warning once a removal succeeds', () => {
    const store = useAuthStore()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const remove = vi.spyOn(Storage.prototype, 'removeItem')
    remove.mockImplementationOnce(() => { throw new Error('blocked') })

    store.clearToken()
    expect(store.storageError).toBe(true)
    store.clearToken()
    expect(store.storageError).toBe(false)
  })

  it.each([
    [true, true], [true, false], [false, true], [false, false],
  ])('clears both storage locations after logout (remember: %s, success: %s)', async (remember, success) => {
    const store = useAuthStore()
    store.setToken(createToken(), remember)
    const post = vi.spyOn(api, 'post')
    if (success) post.mockResolvedValue({ data: null })
    else post.mockRejectedValue(new Error('offline'))

    await store.logout()

    expect(post).toHaveBeenCalledWith('/auth/logout')
    expect(store.token).toBeNull()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBeNull()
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

  it('keeps the replacement session until its own expiration', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const now = Math.floor(Date.now() / 1000)
    const store = useAuthStore()
    store.setToken(createToken(now + 2))
    const replacement = createToken(now + 5)
    store.setToken(replacement)

    vi.advanceTimersByTime(2000)
    expect(store.token).toBe(replacement)
    expect(store.isAuthenticated).toBe(true)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(replacement)

    vi.advanceTimersByTime(3000)
    expect(store.isAuthenticated).toBe(false)
    expect(store.token).toBeNull()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
  })

  it('restores a valid stored session and expires it at the JWT deadline', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const token = createToken(Math.floor(Date.now() / 1000) + 2)
    window.localStorage.setItem('vue-tutorial-token', token)
    const store = useAuthStore()

    store.restoreSession()
    expect(store.isAuthenticated).toBe(true)
    expect(store.token).toBe(token)

    vi.advanceTimersByTime(2000)
    expect(store.isAuthenticated).toBe(false)
    expect(store.hasPermission('PRODUCT:READ')).toBe(false)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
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
