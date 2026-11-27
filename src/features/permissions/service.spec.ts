import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import * as service from './service'

const server = setupServer()
const permission = { id: 12, resource: 'PRODUCT', action: 'READ' }
const page = { content: [permission], page: 0, size: 10, totalElements: 1, totalPages: 1 }
const envelope = (data: unknown) => HttpResponse.json({ success: true, data })
const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'session', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

describe('permissions service', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useAuthStore().setToken(token)
  })
  afterEach(() => server.resetHandlers())

  it('sends authenticated pagination and omits the empty sort', async () => {
    server.use(http.get('*/api/v1/permissions', ({ request }) => {
      expect(request.headers.get('authorization')).toBe(`Bearer ${token}`)
      expect([...new URL(request.url).searchParams.entries()]).toEqual([['page', '0'], ['size', '1000']])
      return envelope(page)
    }))
    await expect(service.getAll({ page: 0, size: 1000, sort: '' })).resolves.toEqual(page)
  })

  it('preserves a nonempty sort', async () => {
    server.use(http.get('*/api/v1/permissions', ({ request }) => {
      expect(new URL(request.url).searchParams.get('sort')).toBe('resource,asc')
      return envelope(page)
    }))
    await expect(service.getAll({ sort: 'resource,asc' })).resolves.toEqual(page)
  })

  it('creates a permission with the exact request and unwraps the response', async () => {
    const body = { resource: 'PRODUCT', action: 'READ' }
    server.use(http.post('*/api/v1/permissions', async ({ request }) => {
      expect(await request.json()).toEqual(body)
      return envelope(permission)
    }))
    await expect(service.create(body)).resolves.toEqual(permission)
  })

  it('deletes the requested permission', async () => {
    server.use(http.delete('*/api/v1/permissions/12', () => new HttpResponse(null, { status: 204 })))
    await expect(service.delete(12)).resolves.toBeUndefined()
  })

  it.each([
    ['list', 'get', '*/api/v1/permissions', 500, () => service.getAll({})],
    ['create', 'post', '*/api/v1/permissions', 409, () => service.create({ resource: 'PRODUCT', action: 'READ' })],
    ['delete', 'delete', '*/api/v1/permissions/12', 422, () => service.delete(12)],
  ] as const)('propagates %s failure', async (_name, method, url, status, call) => {
    server.use(http[method](url, () => HttpResponse.json({ detail: 'Rejected' }, { status })))
    await expect(call()).rejects.toMatchObject(status === 500 ? { status, kind: 'SERVER' } : { status, message: 'Rejected' })
  })
})
