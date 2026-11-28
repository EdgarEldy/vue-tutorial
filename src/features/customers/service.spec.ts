import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import * as customers from './service'

const request = { first_name: 'Ada', last_name: 'Lovelace', telephone: '+123456789', email: 'ada@example.test', address: 'London' }
const customer = { ...request, id: 7, products: [], total: 0 }
const page = { content: [customer], page: 0, size: 10, totalElements: 1, totalPages: 1 }
const orders = { content: [{ id: 11, order_number: 'ORD-11' }], page: 1, size: 5, totalElements: 6, totalPages: 2 }
const envelope = (data: unknown) => ({ success: true, message: 'OK', data, timestamp: '2026-01-01T00:00:00Z' })
const token = `x.${btoa(JSON.stringify({ sub: 'admin', jti: 'session', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const server = setupServer()

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
  expect(useAuthStore().setToken(token)).toBe(true)
})
afterEach(() => { useAuthStore().clearToken(); server.resetHandlers() })

describe('authenticated customer service', () => {
  it('sends pagination, sort and trimmed search, omitting blank search', async () => {
    const calls: { params: Record<string, string>; auth: string | null }[] = []
    server.use(http.get('*/api/v1/customers', ({ request: req }) => {
      calls.push({ params: Object.fromEntries(new URL(req.url).searchParams), auth: req.headers.get('authorization') })
      return HttpResponse.json(envelope(page))
    }))
    await expect(customers.getAll({ page: 1, size: 10, sort: 'lastName,asc', search: ' Ada ' })).resolves.toEqual(page)
    await expect(customers.getAll({ page: 0, size: 10, search: '  ' })).resolves.toEqual(page)
    expect(calls).toEqual([
      { params: { page: '1', size: '10', sort: 'lastName,asc', search: 'Ada' }, auth: `Bearer ${token}` },
      { params: { page: '0', size: '10' }, auth: `Bearer ${token}` },
    ])
  })

  it('unwraps authenticated detail and maps missing customers', async () => {
    server.use(http.get('*/api/v1/customers/:id', ({ request: req, params }) => {
      expect(req.headers.get('authorization')).toBe(`Bearer ${token}`)
      return params.id === '7' ? HttpResponse.json(envelope(customer)) : HttpResponse.json({ detail: 'Customer missing' }, { status: 404 })
    }))
    await expect(customers.getById(7)).resolves.toEqual(customer)
    await expect(customers.getById(99)).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404, message: 'Customer missing' })
  })

  it('fetches the correct authenticated orders page and maps a missing customer', async () => {
    const calls: { id: string | readonly string[] | undefined; params: Record<string, string> }[] = []
    server.use(http.get('*/api/v1/customers/:id/orders', ({ request: req, params }) => {
      expect(req.headers.get('authorization')).toBe(`Bearer ${token}`)
      calls.push({ id: params.id, params: Object.fromEntries(new URL(req.url).searchParams) })
      return params.id === '7' ? HttpResponse.json(envelope(orders)) : HttpResponse.json({ message: 'Customer missing' }, { status: 404 })
    }))
    await expect(customers.getOrders(7, { page: 1, size: 5, sort: 'id,desc' })).resolves.toEqual(orders)
    await expect(customers.getOrders(99, { page: 0, size: 5 })).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404 })
    expect(calls).toEqual([
      { id: '7', params: { page: '1', size: '5', sort: 'id,desc' } },
      { id: '99', params: { page: '0', size: '5' } },
    ])
  })

  it('omits empty order sort and trims a nonempty sort', async () => {
    const calls: Record<string, string>[] = []
    server.use(http.get('*/api/v1/customers/:id/orders', ({ request: req }) => {
      expect(req.headers.get('authorization')).toBe(`Bearer ${token}`)
      calls.push(Object.fromEntries(new URL(req.url).searchParams))
      return HttpResponse.json(envelope(orders))
    }))
    await customers.getOrders(7, { page: 0, size: 5, sort: '' })
    await customers.getOrders(7, { page: 0, size: 5, sort: '   ' })
    await customers.getOrders(7, { page: 0, size: 5, sort: ' id,desc ' })
    expect(calls).toEqual([
      { page: '0', size: '5' },
      { page: '0', size: '5' },
      { page: '0', size: '5', sort: 'id,desc' },
    ])
  })

  it('creates and updates with bearer token, exact body and unwrapped data', async () => {
    const calls: string[] = []
    server.use(
      http.post('*/api/v1/customers', async ({ request: req }) => {
        expect(req.headers.get('authorization')).toBe(`Bearer ${token}`)
        expect(await req.json()).toEqual(request)
        calls.push('POST')
        return HttpResponse.json(envelope(customer))
      }),
      http.put('*/api/v1/customers/:id', async ({ request: req, params }) => {
        expect(params.id).toBe('7')
        expect(req.headers.get('authorization')).toBe(`Bearer ${token}`)
        expect(await req.json()).toEqual(request)
        calls.push('PUT')
        return HttpResponse.json(envelope(customer))
      }),
    )
    await expect(customers.create(request)).resolves.toEqual(customer)
    await expect(customers.update(7, request)).resolves.toEqual(customer)
    expect(calls).toEqual(['POST', 'PUT'])
  })

  it('propagates duplicate-email 422 on create and update', async () => {
    server.use(
      http.post('*/api/v1/customers', () => HttpResponse.json({ message: 'Email already exists' }, { status: 422 })),
      http.put('*/api/v1/customers/:id', () => HttpResponse.json({ message: 'Email already exists' }, { status: 422 })),
    )
    await expect(customers.create(request)).rejects.toMatchObject({ kind: 'BUSINESS_RULE', status: 422, message: 'Email already exists' })
    await expect(customers.update(7, request)).rejects.toMatchObject({ kind: 'BUSINESS_RULE', status: 422, message: 'Email already exists' })
  })

  it('deletes with credentials and propagates 404', async () => {
    server.use(http.delete('*/api/v1/customers/:id', ({ request: req, params }) => {
      expect(req.headers.get('authorization')).toBe(`Bearer ${token}`)
      return params.id === '7' ? new HttpResponse(null, { status: 204 }) : HttpResponse.json({ detail: 'Customer missing' }, { status: 404 })
    }))
    await expect(customers.delete(7)).resolves.toBeUndefined()
    await expect(customers.delete(99)).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404 })
  })
})
