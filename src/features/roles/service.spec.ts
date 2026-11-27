import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import * as service from './service'

const server = setupServer()
const role = { id: 12, role_name: 'ADMIN', permissions: [] }
const page = { content: [role], page: 0, size: 10, totalElements: 1, totalPages: 1 }
const envelope = (data: unknown) => HttpResponse.json({ success: true, data })
const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'session', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

describe('roles service', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useAuthStore().setToken(token)
  })
  afterEach(() => server.resetHandlers())

  it('sends authenticated pagination, omits empty sort and unwraps the page', async () => {
    server.use(http.get('*/api/v1/roles', ({ request }) => {
      expect(request.headers.get('authorization')).toBe(`Bearer ${token}`)
      expect([...new URL(request.url).searchParams.entries()]).toEqual([['page', '0'], ['size', '1000']])
      return envelope(page)
    }))
    await expect(service.getAll({ page: 0, size: 1000, sort: '' })).resolves.toEqual(page)
  })

  it('preserves a nonempty sort expression', async () => {
    server.use(http.get('*/api/v1/roles', ({ request }) => {
      expect(new URL(request.url).searchParams.get('sort')).toBe('role_name,asc')
      return envelope(page)
    }))
    await expect(service.getAll({ sort: 'role_name,asc' })).resolves.toEqual(page)
  })

  it('creates a role with the documented body', async () => {
    server.use(http.post('*/api/v1/roles', async ({ request }) => {
      expect(await request.json()).toEqual({ role_name: 'ADMIN' })
      return envelope(role)
    }))
    await expect(service.create({ role_name: 'ADMIN' })).resolves.toEqual(role)
  })

  it('updates the correct role', async () => {
    server.use(http.put('*/api/v1/roles/12', async ({ request }) => {
      expect(await request.json()).toEqual({ role_name: 'ADMIN' })
      return envelope(role)
    }))
    await expect(service.update(12, { role_name: 'ADMIN' })).resolves.toEqual(role)
  })

  it('deletes the correct role', async () => {
    server.use(http.delete('*/api/v1/roles/12', () => new HttpResponse(null, { status: 204 })))
    await expect(service.delete(12)).resolves.toBeUndefined()
  })

  it('sends only the caller-provided permission diff', async () => {
    const diff = { add: [3], remove: [4] }
    server.use(http.patch('*/api/v1/roles/12/permissions', async ({ request }) => {
      expect(await request.json()).toEqual(diff)
      return envelope(role)
    }))
    await expect(service.updatePermissions(12, diff)).resolves.toEqual(role)
  })

  it.each([
    ['list', 'get', '*/api/v1/roles', 500, () => service.getAll({})],
    ['create', 'post', '*/api/v1/roles', 409, () => service.create({ role_name: 'ADMIN' })],
    ['update', 'put', '*/api/v1/roles/12', 404, () => service.update(12, { role_name: 'ADMIN' })],
    ['delete', 'delete', '*/api/v1/roles/12', 422, () => service.delete(12)],
    ['permissions', 'patch', '*/api/v1/roles/12/permissions', 400, () => service.updatePermissions(12, { add: [], remove: [] })],
  ] as const)('propagates %s failure', async (_name, method, url, status, call) => {
    server.use(http[method](url, () => HttpResponse.json({ detail: 'Rejected' }, { status })))
    await expect(call()).rejects.toMatchObject(status === 500 ? { status, kind: 'SERVER' } : { status, message: 'Rejected' })
  })
})
