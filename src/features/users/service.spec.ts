import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import * as service from './service'

const server = setupServer()
const user = { id: 12, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: [] }
const page = { content: [user], page: 1, size: 10, totalElements: 1, totalPages: 2 }
const envelope = (data: unknown) => HttpResponse.json({ success: true, message: 'OK', data, timestamp: '' })
const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'session', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

describe('users service', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useAuthStore().setToken(token)
  })
  afterEach(() => server.resetHandlers())

  it('sends pagination and bearer credentials while omitting empty sort', async () => {
    server.use(http.get('*/api/v1/users', ({ request }) => {
      expect(request.headers.get('authorization')).toBe(`Bearer ${token}`)
      expect([...new URL(request.url).searchParams.entries()]).toEqual([['page', '1'], ['size', '10']])
      return envelope(page)
    }))
    await expect(service.getAll({ page: 1, size: 10, sort: '' })).resolves.toEqual(page)
  })

  it('passes a nonempty sort to the list endpoint', async () => {
    server.use(http.get('*/api/v1/users', ({ request }) => {
      expect(new URL(request.url).searchParams.get('sort')).toBe('username,asc')
      return envelope(page)
    }))
    await expect(service.getAll({ sort: 'username,asc' })).resolves.toEqual(page)
  })

  it('gets detail and unwraps the user', async () => {
    server.use(http.get('*/api/v1/users/12', () => envelope(user)))
    await expect(service.getById(12)).resolves.toEqual(user)
  })

  it('sends the profile changes and unwraps the result', async () => {
    const body = { username: 'updated', email: 'new@example.com' }
    server.use(http.put('*/api/v1/users/12', async ({ request }) => {
      expect(await request.json()).toEqual(body)
      return envelope({ ...user, ...body })
    }))
    await expect(service.update(12, body)).resolves.toEqual({ ...user, ...body })
  })

  it('deletes the requested user', async () => {
    server.use(http.delete('*/api/v1/users/12', () => new HttpResponse(null, { status: 204 })))
    await expect(service.delete(12)).resolves.toBeUndefined()
  })

  it.each(['lock', 'unlock'] as const)('uses the dedicated %s endpoint', async (action) => {
    server.use(http.patch(`*/api/v1/users/12/${action}`, () => envelope(user)))
    await expect(service[action](12)).resolves.toEqual(user)
  })

  it('sends the exact role diff and unwraps the updated user', async () => {
    const diff = { add: [2], remove: [1] }
    server.use(http.patch('*/api/v1/users/12/roles', async ({ request }) => {
      expect(await request.json()).toEqual(diff)
      return envelope(user)
    }))
    await expect(service.updateRoles(12, diff)).resolves.toEqual(user)
  })

  it.each([
    ['list', 'get', '*/api/v1/users', 500, () => service.getAll({})],
    ['detail', 'get', '*/api/v1/users/12', 404, () => service.getById(12)],
    ['update', 'put', '*/api/v1/users/12', 422, () => service.update(12, { username: 'taken' })],
    ['delete', 'delete', '*/api/v1/users/12', 404, () => service.delete(12)],
    ['lock', 'patch', '*/api/v1/users/12/lock', 422, () => service.lock(12)],
    ['unlock', 'patch', '*/api/v1/users/12/unlock', 404, () => service.unlock(12)],
    ['roles', 'patch', '*/api/v1/users/12/roles', 400, () => service.updateRoles(12, { add: [], remove: [] })],
  ] as const)('propagates %s failure', async (_name, method, url, status, call) => {
    server.use(http[method](url, () => HttpResponse.json({ detail: 'Rejected' }, { status })))
    await expect(call()).rejects.toMatchObject(status === 500 ? { status, kind: 'SERVER' } : { status, message: 'Rejected' })
  })
})
