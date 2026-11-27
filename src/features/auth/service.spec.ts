import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import { login, me, resetPassword } from './service'

const server = setupServer()

function token(): string {
  const payload = btoa(JSON.stringify({
    sub: 'alex',
    jti: 'session',
    roles: [],
    permissions: [],
    exp: Math.floor(Date.now() / 1000) + 3600,
  }))
  return `header.${payload}.signature`
}

describe('authentication service', () => {
  beforeAll(() => server.listen())
  afterAll(() => server.close())
  beforeEach(() => {
    window.localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => server.resetHandlers())

  it('unwraps login data without sending an existing bearer token', async () => {
    useAuthStore().setToken(token())
    let authorization: string | null = null
    const data = { access_token: 'access', refresh_token: 'refresh', token_type: 'Bearer', expires_in: 3600 }
    server.use(http.post('*/api/v1/auth/login', ({ request }) => {
      authorization = request.headers.get('authorization')
      return HttpResponse.json({ success: true, message: '', data, timestamp: '' })
    }))

    await expect(login({ email: 'alex@example.com', password: 'password' })).resolves.toEqual(data)
    expect(authorization).toBeNull()
  })

  it('places the reset token only in the query and passwords in the body', async () => {
    let queryToken: string | null = null
    let body: unknown
    let authorization: string | null = null
    useAuthStore().setToken(token())
    server.use(http.post('*/api/v1/auth/reset-password', async ({ request }) => {
      queryToken = new URL(request.url).searchParams.get('token')
      authorization = request.headers.get('authorization')
      body = await request.json()
      return new HttpResponse(null, { status: 200 })
    }))
    const passwords = { new_password: 'password', confirm_password: 'password' }

    await resetPassword('reset-token', passwords)

    expect(queryToken).toBe('reset-token')
    expect(body).toEqual(passwords)
    expect(authorization).toBeNull()
  })

  it('uses the bearer token and unwraps the current user response', async () => {
    const sessionToken = token()
    useAuthStore().setToken(sessionToken)
    let authorization: string | null = null
    const data = { id: 1, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: [] }
    server.use(http.get('*/api/v1/auth/me', ({ request }) => {
      authorization = request.headers.get('authorization')
      return HttpResponse.json({ success: true, message: '', data, timestamp: '' })
    }))

    await expect(me()).resolves.toEqual(data)
    expect(authorization).toBe(`Bearer ${sessionToken}`)
  })
})
