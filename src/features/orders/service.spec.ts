import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import * as orders from './service'

const token = `x.${btoa(JSON.stringify({ sub: 'admin', jti: 'order-session', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const order = { id: 7, order_number: 'ORD-7', status: 'PENDING', customer: { id: 2 }, product: { id: 3 }, quantity: 2, total_amount: 31, items: [] }
const page = { content: [order], page: 1, size: 10, totalElements: 11, totalPages: 2 }
const envelope = (data: unknown) => ({ success: true, message: 'OK', data, timestamp: '2026-01-01T00:00:00Z' })
const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
  useAuthStore().setToken(token)
})
afterEach(() => { useAuthStore().clearToken(); server.resetHandlers() })

describe('orders HTTP contract', () => {
  it('requests a flat page with only documented pagination and trimmed sort', async () => {
    const calls: Record<string, string>[] = []
    server.use(http.get('*/api/v1/orders', ({ request }) => {
      expect(request.headers.get('authorization')).toBe(`Bearer ${token}`)
      calls.push(Object.fromEntries(new URL(request.url).searchParams))
      return HttpResponse.json(envelope(page))
    }))
    await expect(orders.getOrders({ page: 1, size: 10, sort: ' id,desc ' })).resolves.toEqual(page)
    await orders.getOrders({ page: 0, size: 10, sort: '  ' })
    expect(calls).toEqual([{ page: '1', size: '10', sort: 'id,desc' }, { page: '0', size: '10' }])
  })

  it('uses the correct methods, IDs and bodies, including checkout with no body', async () => {
    const calls: unknown[] = []
    const capture = async ({ request }: { request: Request }) => {
      const text = await request.text()
      calls.push([request.method, new URL(request.url).pathname, request.headers.get('authorization'), text])
      return request.method === 'DELETE' ? new HttpResponse(null, { status: 204 }) : HttpResponse.json(envelope(order))
    }
    server.use(http.get('*/api/v1/orders/:id', capture), http.post('*/api/v1/orders', capture),
      http.put('*/api/v1/orders/:id', capture), http.patch('*/api/v1/orders/:id/status', capture),
      http.delete('*/api/v1/orders/:id', capture))
    await expect(orders.getOrder(7)).resolves.toEqual(order)
    await expect(orders.checkout()).resolves.toEqual(order)
    await expect(orders.updateOrder(7, { customer_id: 2, product_id: 3, quantity: 2 })).resolves.toEqual(order)
    await expect(orders.updateStatus(7, { status: 'CONFIRMED' })).resolves.toEqual(order)
    await expect(orders.deleteOrder(7)).resolves.toBeUndefined()
    const auth = `Bearer ${token}`
    expect(calls).toEqual([
      ['GET', '/api/v1/orders/7', auth, ''],
      ['POST', '/api/v1/orders', auth, ''],
      ['PUT', '/api/v1/orders/7', auth, JSON.stringify({ customer_id: 2, product_id: 3, quantity: 2 })],
      ['PATCH', '/api/v1/orders/7/status', auth, JSON.stringify({ status: 'CONFIRMED' })],
      ['DELETE', '/api/v1/orders/7', auth, ''],
    ])
  })

  it('propagates critical errors from every endpoint', async () => {
    server.use(
      http.get('*/api/v1/orders', () => HttpResponse.json({ detail: 'Unavailable' }, { status: 500 })),
      http.get('*/api/v1/orders/:id', () => HttpResponse.json({ detail: 'Missing' }, { status: 404 })),
      http.post('*/api/v1/orders', () => HttpResponse.json({ detail: 'Empty cart' }, { status: 422 })),
      http.put('*/api/v1/orders/:id', () => HttpResponse.json({ detail: 'Stale' }, { status: 409 })),
      http.patch('*/api/v1/orders/:id/status', () => HttpResponse.json({ detail: 'Invalid transition' }, { status: 422 })),
      http.delete('*/api/v1/orders/:id', () => HttpResponse.json({ detail: 'Missing' }, { status: 404 })),
    )
    await expect(orders.getOrders({ page: 0, size: 10 })).rejects.toMatchObject({ kind: 'SERVER', status: 500 })
    await expect(orders.getOrder(7)).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404 })
    await expect(orders.checkout()).rejects.toMatchObject({ kind: 'BUSINESS_RULE', status: 422, message: 'Empty cart' })
    await expect(orders.updateOrder(7, { customer_id: 2, product_id: 3, quantity: 2 })).rejects.toMatchObject({ kind: 'CONFLICT', status: 409 })
    await expect(orders.updateStatus(7, { status: 'CANCELLED' })).rejects.toMatchObject({ kind: 'BUSINESS_RULE', status: 422 })
    await expect(orders.deleteOrder(7)).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404 })
  })
})
