import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { api } from '@/plugins/axios'
import { useAuthStore } from './auth'

function createToken(exp = Math.floor(Date.now() / 1000) + 3600, jti = 'session'): string {
  const payload = {
    sub: 'alex',
    jti,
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

  it('rejects a blank session identifier on login and restoration', () => {
    const invalid = createToken(undefined, '')
    const store = useAuthStore()
    expect(store.setToken(invalid)).toBe(false)
    expect(store.isAuthenticated).toBe(false)

    window.sessionStorage.clear()
    window.localStorage.setItem('vue-tutorial-token', invalid)
    setActivePinia(createPinia())
    const restored = useAuthStore()
    restored.restoreSession()
    expect(restored.isAuthenticated).toBe(false)
    expect(restored.token).toBeNull()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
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

  it('suppresses persistent fallback when changing to a tab-scoped session', () => {
    const store = useAuthStore()
    const token = createToken()

    store.setToken(token, true)
    store.setToken(token, false)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(token)
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBe(token)
    store.clearToken()
    setActivePinia(createPinia())
    const restored = useAuthStore()
    restored.restoreSession()
    expect(restored.token).toBeNull()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(token)
    restored.setToken(token, true)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(token)
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBeNull()
    restored.clearToken()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBeNull()
  })

  it('clears the storage warning once a removal succeeds', () => {
    const store = useAuthStore()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    store.setToken(createToken())
    const remove = vi.spyOn(Storage.prototype, 'removeItem')
    remove.mockImplementationOnce(() => { throw new Error('blocked') })
      .mockImplementationOnce(() => { throw new Error('blocked') })

    store.clearToken()
    expect(store.storageError).toBe(true)
    expect(window.sessionStorage.getItem('vue-tutorial-suppress-persistent')).toBe('signed-out')
    store.clearToken()
    expect(store.storageError).toBe(true)
    expect(window.localStorage.getItem('vue-tutorial-token')).not.toBeNull()
    store.clearToken()
    expect(store.storageError).toBe(false)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
  })

  it.each([
    [true, true], [true, false], [false, true], [false, false],
  ])('clears both storage locations after logout (remember: %s, success: %s)', async (remember, success) => {
    const store = useAuthStore()
    store.setToken(createToken(), remember)
    const post = vi.spyOn(api, 'post')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    if (success) post.mockResolvedValue({ data: null })
    else post.mockRejectedValue(new Error('offline'))

    await store.logout()

    expect(post).toHaveBeenCalledWith('/auth/logout', undefined, { timeout: 10_000 })
    expect(store.token).toBeNull()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBeNull()
  })

  it('preserves a different persistent session when a tab-scoped session is restored and cleared', () => {
    const persistent = createToken(Math.floor(Date.now() / 1000) + 3600)
    const temporary = createToken(Math.floor(Date.now() / 1000) + 7200)
    window.localStorage.setItem('vue-tutorial-token', persistent)
    window.sessionStorage.setItem('vue-tutorial-token', temporary)

    const store = useAuthStore()
    store.restoreSession()
    expect(store.token).toBe(temporary)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(persistent)
    store.clearToken()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(persistent)
    setActivePinia(createPinia())
    useAuthStore().restoreSession()
    expect(useAuthStore().token).toBeNull()
  })

  it('keeps the shared persistent account available in another tab after switching', () => {
    const persistent = createToken()
    const temporary = createToken(Math.floor(Date.now() / 1000) + 7200)
    const store = useAuthStore()
    store.setToken(persistent)
    store.setToken(temporary, false)

    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(persistent)
    window.sessionStorage.clear()
    setActivePinia(createPinia())
    useAuthStore().restoreSession()
    expect(useAuthStore().token).toBe(persistent)
  })

  it('does not restore a stale temporary account if its removal fails during a switch', () => {
    const store = useAuthStore()
    store.setToken(createToken(), false)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked') })
    store.setToken(createToken(Math.floor(Date.now() / 1000) + 7200), true)
    expect(store.storageError).toBe(true)
    store.clearToken()
    expect(store.storageError).toBe(true)
    expect(window.sessionStorage.getItem('vue-tutorial-suppress-persistent')).toBe('signed-out')

    setActivePinia(createPinia())
    useAuthStore().restoreSession()
    expect(useAuthStore().token).toBeNull()
  })

  it('rejects a new account if the tab-state marker cannot be written', () => {
    const store = useAuthStore()
    const persistent = createToken()
    const replacement = createToken(Math.floor(Date.now() / 1000) + 7200)
    store.setToken(persistent)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })

    expect(store.setToken(replacement, false)).toBe(false)
    expect(store.setToken(persistent, false)).toBe(false)

    expect(store.token).toBe(persistent)
    expect(store.storageError).toBe(true)
    expect(window.sessionStorage.getItem('vue-tutorial-token')).toBeNull()
    write.mockRestore()
    setActivePinia(createPinia())
    useAuthStore().restoreSession()
    expect(useAuthStore().token).toBe(persistent)
  })

  it('preserves a persistent session replaced by another tab before logout', () => {
    const store = useAuthStore()
    store.setToken(createToken())
    const otherToken = createToken(Math.floor(Date.now() / 1000) + 7200)
    window.localStorage.setItem('vue-tutorial-token', otherToken)

    store.clearToken()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(otherToken)
  })

  it('clears immediately and does not erase a new session when logout finishes late', async () => {
    const store = useAuthStore()
    store.setToken(createToken())
    let finish: (value: { data: null }) => void = () => {}
    vi.spyOn(api, 'post').mockReturnValue(new Promise((resolve) => { finish = resolve }))

    const logout = store.logout()
    expect(store.token).toBeNull()
    const replacement = createToken(Math.floor(Date.now() / 1000) + 7200)
    store.setToken(replacement)
    finish({ data: null })
    await logout
    expect(store.token).toBe(replacement)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(replacement)
  })

  it('does not send an anonymous logout request', async () => {
    const post = vi.spyOn(api, 'post')
    await useAuthStore().logout()
    expect(post).not.toHaveBeenCalled()
  })

  it('does not log the credential-bearing logout error', async () => {
    const store = useAuthStore()
    store.setToken(createToken())
    vi.spyOn(api, 'post').mockRejectedValue({ config: { headers: { Authorization: 'Bearer secret' } } })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await store.logout()
    expect(log).toHaveBeenCalledWith('Unable to revoke the session on the server.')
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
