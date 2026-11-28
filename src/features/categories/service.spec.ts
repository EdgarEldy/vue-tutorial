import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import * as service from './service'

const server = setupServer()
const category = { id: 12, category_name: 'Books', created_at: '2026-01-01', updated_at: '2026-01-02', products: [] }
const page = { content: [category], page: 1, size: 10, totalElements: 11, totalPages: 2 }
const envelope = (data: unknown) => HttpResponse.json({ success: true, message: 'OK', data, timestamp: '' })
const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'categories-service', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

describe('categories service', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    setActivePinia(createPinia())
    useAuthStore().setToken(token)
  })
  afterEach(() => server.resetHandlers())

  it('sends zero-based pagination but no empty sort or credentials on public list', async () => {
    server.use(http.get('*/api/v1/categories', ({ request }) => {
      expect(request.headers.get('authorization')).toBeNull()
      expect([...new URL(request.url).searchParams.entries()]).toEqual([['page', '1'], ['size', '10']])
      return envelope(page)
    }))
    await expect(service.getAll({ page: 1, size: 10, sort: '' })).resolves.toEqual(page)
  })

  it('passes a nonempty sort', async () => {
    server.use(http.get('*/api/v1/categories', ({ request }) => {
      expect(new URL(request.url).searchParams.get('sort')).toBe('category_name,asc')
      return envelope(page)
    }))
    await expect(service.getAll({ page: 1, size: 10, sort: 'category_name,asc' })).resolves.toEqual(page)
  })

  it('reads public detail without the bearer token and unwraps products', async () => {
    const detail = { ...category, products: [{ id: 4, product_name: 'Novel' }] }
    server.use(http.get('*/api/v1/categories/12', ({ request }) => {
      expect(request.headers.get('authorization')).toBeNull()
      return envelope(detail)
    }))
    await expect(service.getById(12)).resolves.toEqual(detail)
  })

  it.each(['create', 'update'] as const)('%s sends credentials and the exact body', async (method) => {
    const body = { category_name: 'Books' }
    const handler = method === 'create' ? http.post : http.put
    const url = method === 'create' ? '*/api/v1/categories' : '*/api/v1/categories/12'
    server.use(handler(url, async ({ request }) => {
      expect(request.headers.get('authorization')).toBe(`Bearer ${token}`)
      expect(await request.json()).toEqual(body)
      return envelope(category)
    }))
    await expect(method === 'create' ? service.create(body) : service.update(12, body)).resolves.toEqual(category)
  })

  it('deletes with bearer credentials', async () => {
    server.use(http.delete('*/api/v1/categories/12', ({ request }) => {
      expect(request.headers.get('authorization')).toBe(`Bearer ${token}`)
      return new HttpResponse(null, { status: 204 })
    }))
    await expect(service.delete(12)).resolves.toBeUndefined()
  })

  it.each([
    ['list', 'get', '*/api/v1/categories', 500, () => service.getAll({ page: 0, size: 10 }), 'SERVER'],
    ['detail', 'get', '*/api/v1/categories/12', 404, () => service.getById(12), 'NOT_FOUND'],
    ['create', 'post', '*/api/v1/categories', 400, () => service.create({ category_name: 'x' }), 'VALIDATION'],
    ['update', 'put', '*/api/v1/categories/12', 409, () => service.update(12, { category_name: 'Books' }), 'CONFLICT'],
    ['delete', 'delete', '*/api/v1/categories/12', 422, () => service.delete(12), 'BUSINESS_RULE'],
  ] as const)('maps %s failure', async (_label, method, url, status, call, kind) => {
    server.use(http[method](url, () => HttpResponse.json({ detail: 'Rejected', fieldErrors: { category_name: 'Invalid' } }, { status })))
    await expect(call()).rejects.toMatchObject({ status, kind, ...(status === 500 ? {} : { message: 'Rejected' }), ...(status === 400 ? { fieldErrors: { category_name: 'Invalid' } } : {}) })
  })
})
