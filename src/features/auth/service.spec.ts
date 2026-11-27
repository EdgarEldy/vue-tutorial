import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import { activateAccount, forgotPassword, login, logout, me, register, resetPassword, updateProfile } from './service'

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
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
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

  it('sends login credentials and leaves an existing session intact on 401', async () => {
    const sessionToken = token()
    useAuthStore().setToken(sessionToken)
    const credentials = { email: 'alex@example.com', password: 'example' }
    let body: unknown
    server.use(http.post('*/api/v1/auth/login', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ detail: 'Invalid credentials' }, { status: 401 })
    }))

    await expect(login(credentials)).rejects.toMatchObject({
      kind: 'UNAUTHENTICATED', status: 401, message: 'Invalid credentials',
    })
    expect(body).toEqual(credentials)
    expect(useAuthStore().token).toBe(sessionToken)
  })

  it('registers all six fields without bearer credentials and unwraps the user', async () => {
    useAuthStore().setToken(token())
    const data = { id: 1, enabled: false }
    const fields = { first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', password: 'example', confirm_password: 'example' }
    let body: unknown
    let authorization: string | null = ''
    server.use(http.post('*/api/v1/auth/register', async ({ request }) => {
      body = await request.json()
      authorization = request.headers.get('authorization')
      return HttpResponse.json({ success: true, data })
    }))
    await expect(register(fields)).resolves.toEqual(data)
    expect(body).toEqual(fields)
    expect(authorization).toBeNull()
  })

  it.each([
    [400, 'VALIDATION', { email: 'Invalid email' }],
    [422, 'BUSINESS_RULE', { email: 'Already used' }],
  ])('preserves registration error details for status %s', async (status, kind, fieldErrors) => {
    server.use(http.post('*/api/v1/auth/register', () =>
      HttpResponse.json({ detail: 'Registration failed', fieldErrors }, { status })))
    await expect(register({ first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', password: 'example', confirm_password: 'example' }))
      .rejects.toMatchObject({ kind, status, message: 'Registration failed', fieldErrors })
  })

  it('sends the activation OTP and unwraps the activated user', async () => {
    const fields = { email: 'alex@example.com', activation_code: '012345' }
    const data = { id: 1, enabled: true }
    let body: unknown
    server.use(http.post('*/api/v1/auth/activate-account', async ({ request }) => {
      body = await request.json()
      expect(request.headers.get('authorization')).toBeNull()
      return HttpResponse.json({ success: true, data })
    }))
    await expect(activateAccount(fields)).resolves.toEqual(data)
    expect(body).toEqual(fields)
  })

  it('maps an expired activation code to a validation error', async () => {
    server.use(http.post('*/api/v1/auth/activate-account', () =>
      HttpResponse.json({ detail: 'Code expired' }, { status: 400 })))
    await expect(activateAccount({ email: 'alex@example.com', activation_code: '123456' }))
      .rejects.toMatchObject({ kind: 'VALIDATION', status: 400, message: 'Code expired' })
  })

  it('sends the bearer token to logout', async () => {
    const sessionToken = token()
    useAuthStore().setToken(sessionToken)
    let authorization: string | null = null
    server.use(http.post('*/api/v1/auth/logout', ({ request }) => {
      authorization = request.headers.get('authorization')
      return new HttpResponse(null, { status: 200 })
    }))
    await expect(logout()).resolves.toBeUndefined()
    expect(authorization).toBe(`Bearer ${sessionToken}`)
  })

  it('propagates a logout server failure as an application error', async () => {
    useAuthStore().setToken(token())
    server.use(http.post('*/api/v1/auth/logout', () => new HttpResponse(null, { status: 500 })))
    await expect(logout()).rejects.toMatchObject({ kind: 'SERVER', status: 500 })
  })

  it('sends a public forgot-password request with only the email', async () => {
    useAuthStore().setToken(token())
    let body: unknown
    let authorization: string | null = ''
    server.use(http.post('*/api/v1/auth/forgot-password', async ({ request }) => {
      body = await request.json()
      authorization = request.headers.get('authorization')
      return new HttpResponse(null, { status: 200 })
    }))
    await expect(forgotPassword({ email: 'alex@example.com' })).resolves.toBeUndefined()
    expect(body).toEqual({ email: 'alex@example.com' })
    expect(authorization).toBeNull()
  })

  it('preserves invalid-email feedback from forgot-password', async () => {
    server.use(http.post('*/api/v1/auth/forgot-password', () =>
      HttpResponse.json({ detail: 'Invalid email', fieldErrors: { email: 'Invalid email' } }, { status: 400 })))
    await expect(forgotPassword({ email: 'invalid' }))
      .rejects.toMatchObject({ kind: 'VALIDATION', status: 400, fieldErrors: { email: 'Invalid email' } })
  })

  it('maps a missing current user to not found', async () => {
    useAuthStore().setToken(token())
    server.use(http.get('*/api/v1/auth/me', () =>
      HttpResponse.json({ detail: 'User not found' }, { status: 404 })))
    await expect(me()).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404, message: 'User not found' })
  })

  it('maps an invalid reset token to a validation error', async () => {
    server.use(http.post('*/api/v1/auth/reset-password', () =>
      HttpResponse.json({ detail: 'Token expired' }, { status: 400 })))
    await expect(resetPassword('expired', { new_password: 'example', confirm_password: 'example' }))
      .rejects.toMatchObject({ kind: 'VALIDATION', status: 400, message: 'Token expired' })
  })

  it('updates the correct authenticated user and unwraps the response', async () => {
    const sessionToken = token()
    useAuthStore().setToken(sessionToken)
    const fields = { username: 'new-name', email: 'new@example.com' }
    const data = { id: 12, ...fields }
    let body: unknown
    let authorization: string | null = null
    server.use(http.put('*/api/v1/users/12', async ({ request }) => {
      body = await request.json()
      authorization = request.headers.get('authorization')
      return HttpResponse.json({ success: true, data })
    }))
    await expect(updateProfile(12, fields)).resolves.toEqual(data)
    expect(body).toEqual(fields)
    expect(authorization).toBe(`Bearer ${sessionToken}`)
  })

  it.each([400, 409, 422])('preserves profile update error status %s', async (status) => {
    server.use(http.put('*/api/v1/users/12', () =>
      HttpResponse.json({ detail: 'Update rejected', fieldErrors: { email: 'Unavailable' } }, { status })))
    await expect(updateProfile(12, { email: 'new@example.com' }))
      .rejects.toMatchObject({ status, message: 'Update rejected', fieldErrors: { email: 'Unavailable' } })
  })
})
