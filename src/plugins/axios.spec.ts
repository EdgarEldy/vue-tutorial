import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { api, publicApi } from './axios'

function createToken(subject: string): string {
  const payload = btoa(JSON.stringify({
    sub: subject,
    jti: 'session',
    roles: [],
    permissions: [],
    exp: Math.floor(Date.now() / 1000) + 3600,
  })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  return `header.${payload}.signature`
}

let apiAuthorization: string | null = null
let publicAuthorization: string | null = null

const server = setupServer(
  http.get('*/api/v1/protected', ({ request }) => {
    apiAuthorization = request.headers.get('authorization')
    return HttpResponse.json({ ok: true })
  }),
  http.get('*/api/v1/public', ({ request }) => {
    publicAuthorization = request.headers.get('authorization')
    return HttpResponse.json({ ok: true })
  }),
)

describe('Axios authentication clients', () => {
  beforeAll(() => {
    server.listen()
  })

  afterAll(() => {
    server.close()
  })

  beforeEach(() => {
    setActivePinia(createPinia())
    window.localStorage.clear()
    useAuthStore().setToken(createToken('current'))
    apiAuthorization = null
    publicAuthorization = null
  })

  afterEach(() => {
    server.resetHandlers()
    vi.restoreAllMocks()
  })

  it('adds the session Bearer token to requests from api', async () => {
    const response = await api.get('/protected')

    expect(response.data).toEqual({ ok: true })
    expect(apiAuthorization).toBe(`Bearer ${useAuthStore().token}`)
  })

  it('does not add the stored Bearer token to requests from publicApi', async () => {
    const response = await publicApi.get('/public')

    expect(response.data).toEqual({ ok: true })
    expect(publicAuthorization).toBeNull()
  })

  it('uses the in-memory session when persistent storage writes and removal fail', async () => {
    const store = useAuthStore()
    const replacement = createToken('replacement')
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (this === window.localStorage) throw new Error('blocked')
      setItem.call(this, key, value)
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked') })

    store.setToken(replacement)
    store.restoreSession()
    await api.get('/protected')
    expect(apiAuthorization).toBe(`Bearer ${replacement}`)

    store.clearToken()
    store.restoreSession()
    await api.get('/protected')
    expect(apiAuthorization).toBeNull()
    expect(store.isAuthenticated).toBe(false)
  })

  it('sends no credential when restoring from inaccessible storage fails', async () => {
    setActivePinia(createPinia())
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })

    await api.get('/protected')

    expect(apiAuthorization).toBeNull()
    expect(useAuthStore().isAuthenticated).toBe(false)
  })

  it('clears the session and preserves the current URL on a protected 401', async () => {
    const { router } = await import('@/router')
    await router.push('/categories?search=blue')
    const navigate = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    server.use(http.get('*/api/v1/protected', () => new HttpResponse(null, { status: 401 })))

    await expect(api.get('/protected')).rejects.toMatchObject({ kind: 'UNAUTHENTICATED' })

    expect(useAuthStore().token).toBeNull()
    expect(navigate).toHaveBeenCalledWith({
      path: '/login',
      query: { returnUrl: '/categories?search=blue' },
    })
  })

  it('does not redirect or clear an existing session for a login 401', async () => {
    const { router } = await import('@/router')
    const navigate = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    const token = useAuthStore().token
    server.use(http.post('*/api/v1/auth/login', () => new HttpResponse(null, { status: 401 })))

    await expect(publicApi.post('/auth/login')).rejects.toMatchObject({ kind: 'UNAUTHENTICATED' })

    expect(useAuthStore().token).toBe(token)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('does not clear a replacement session on a delayed 401', async () => {
    const { router } = await import('@/router')
    const navigate = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    let releaseResponse = () => {}
    let markReceived = () => {}
    const received = new Promise<void>((resolve) => { markReceived = resolve })
    const responseReady = new Promise<void>((resolve) => { releaseResponse = resolve })
    server.use(http.get('*/api/v1/protected', async () => {
      markReceived()
      await responseReady
      return new HttpResponse(null, { status: 401 })
    }))

    const request = api.get('/protected')
    await received
    const replacement = createToken('replacement')
    useAuthStore().setToken(replacement)
    releaseResponse()

    await expect(request).rejects.toMatchObject({ kind: 'UNAUTHENTICATED' })
    expect(useAuthStore().token).toBe(replacement)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('does not clear a new session when an anonymous request returns 401', async () => {
    const { router } = await import('@/router')
    const navigate = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    useAuthStore().clearToken()
    let releaseResponse = () => {}
    let markReceived = () => {}
    const received = new Promise<void>((resolve) => { markReceived = resolve })
    const responseReady = new Promise<void>((resolve) => { releaseResponse = resolve })
    server.use(http.get('*/api/v1/protected', async () => {
      markReceived()
      await responseReady
      return new HttpResponse(null, { status: 401 })
    }))

    const request = api.get('/protected')
    await received
    const token = createToken('new-session')
    useAuthStore().setToken(token)
    releaseResponse()

    await expect(request).rejects.toMatchObject({ kind: 'UNAUTHENTICATED' })
    expect(useAuthStore().token).toBe(token)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('sends the original logout token without clearing a later session on 401', async () => {
    const { router } = await import('@/router')
    const navigate = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = useAuthStore()
    const original = store.token
    let releaseResponse = () => {}
    let markReceived = () => {}
    const received = new Promise<void>((resolve) => { markReceived = resolve })
    const responseReady = new Promise<void>((resolve) => { releaseResponse = resolve })
    let authorization: string | null = null
    server.use(http.post('*/api/v1/auth/logout', async ({ request }) => {
      authorization = request.headers.get('authorization')
      markReceived()
      await responseReady
      return new HttpResponse(null, { status: 401 })
    }))

    const logout = store.logout()
    expect(store.token).toBeNull()
    await received
    expect(authorization).toBe(`Bearer ${original}`)
    const replacement = createToken('replacement')
    store.setToken(replacement)
    releaseResponse()
    await logout

    expect(store.token).toBe(replacement)
    expect(navigate).not.toHaveBeenCalled()
  })
})
