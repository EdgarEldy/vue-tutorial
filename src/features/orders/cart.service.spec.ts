import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import * as cart from './cart.service'

const token = `x.${btoa(JSON.stringify({ sub: 'user', jti: 'cart-session', roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const payload = { id: 2, items: [{ id: 9, product_id: 3, product_name: 'Book', unit_price: 8, quantity: 2, subtotal: 16 }], total: 16 }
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

describe('cart HTTP contract', () => {
  it('sends authenticated requests to each endpoint and unwraps the server cart', async () => {
    const calls: unknown[] = []
    const capture = async ({ request }: { request: Request }) => {
      const body = await request.text()
      calls.push([request.method, new URL(request.url).pathname, request.headers.get('authorization'), body ? JSON.parse(body) : null])
      return HttpResponse.json(envelope(payload))
    }
    server.use(http.get('*/api/v1/cart', capture), http.post('*/api/v1/cart/items', capture),
      http.patch('*/api/v1/cart/items/:id', capture), http.delete('*/api/v1/cart/items/:id', capture),
      http.delete('*/api/v1/cart', capture))
    await expect(cart.getCart()).resolves.toEqual(payload)
    await expect(cart.addItem({ product_id: 3, quantity: 2 })).resolves.toEqual(payload)
    await expect(cart.updateItem(9, { quantity: 4 })).resolves.toEqual(payload)
    await expect(cart.removeItem(9)).resolves.toEqual(payload)
    await expect(cart.clearCart()).resolves.toEqual(payload)
    const auth = `Bearer ${token}`
    expect(calls).toEqual([
      ['GET', '/api/v1/cart', auth, null],
      ['POST', '/api/v1/cart/items', auth, { product_id: 3, quantity: 2 }],
      ['PATCH', '/api/v1/cart/items/9', auth, { quantity: 4 }],
      ['DELETE', '/api/v1/cart/items/9', auth, null],
      ['DELETE', '/api/v1/cart', auth, null],
    ])
  })

  it('preserves endpoint errors for each cart operation', async () => {
    server.use(
      http.get('*/api/v1/cart', () => HttpResponse.json({ detail: 'Unavailable' }, { status: 500 })),
      http.post('*/api/v1/cart/items', () => HttpResponse.json({ detail: 'Invalid quantity' }, { status: 422 })),
      http.patch('*/api/v1/cart/items/:id', () => HttpResponse.json({ detail: 'Missing item' }, { status: 404 })),
      http.delete('*/api/v1/cart/items/:id', () => HttpResponse.json({ detail: 'Missing item' }, { status: 404 })),
      http.delete('*/api/v1/cart', () => HttpResponse.json({ detail: 'Unavailable' }, { status: 500 })),
    )
    await expect(cart.getCart()).rejects.toMatchObject({ kind: 'SERVER', status: 500 })
    await expect(cart.addItem({ product_id: 3, quantity: 0 })).rejects.toMatchObject({ kind: 'BUSINESS_RULE', status: 422, message: 'Invalid quantity' })
    await expect(cart.updateItem(9, { quantity: 2 })).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404 })
    await expect(cart.removeItem(9)).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404 })
    await expect(cart.clearCart()).rejects.toMatchObject({ kind: 'SERVER', status: 500 })
  })
})
