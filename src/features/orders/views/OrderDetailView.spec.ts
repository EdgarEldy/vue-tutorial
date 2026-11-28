import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { useAuthStore } from '@/stores/auth'
import OrderDetailView from './OrderDetailView.vue'

const order = { id: 7, order_number: 'ORD-7', status: 'CONFIRMED', customer: { id: 2, first_name: 'Ada', last_name: 'Lovelace', email: 'a@example.test', telephone: '123', address: 'London' }, product: { id: 3 }, quantity: 2, total_amount: 37, items: [{ id: 9, product_id: 3, product_name: 'Book', unit_price: 10, quantity: 2, subtotal: 20 }] }
const envelope = (data: unknown) => ({ success: true, message: 'OK', data, timestamp: '2026-01-01T00:00:00Z' })
const token = (roles: string[]) => `x.${btoa(JSON.stringify({ sub: 'user', jti: 'one', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const server = setupServer()
let client: QueryClient
let pinia: ReturnType<typeof createPinia>
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(['CUSTOMER']))
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(() => { cleanup(); client.clear(); useAuthStore().clearToken(); server.resetHandlers(); vi.unstubAllGlobals() })
async function mount(path = '/orders/7') {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/orders', name: 'orders', component: { template: '<div />' } },
    { path: '/orders/:id', name: 'order-detail', component: OrderDetailView },
    { path: '/customers/:id/orders', name: 'customer-orders', component: { template: '<div />' } },
  ] })
  await router.push(path)
  await router.isReady()
  render(OrderDetailView, { global: {
    plugins: [pinia, router, createVuetify({ components, directives }), [VueQueryPlugin, { queryClient: client }]],
    stubs: { OrderStatusDialog: true },
  } })
}
describe('order detail', () => {
  it('shows loading then order, customer, items and server total for non-admins', async () => {
    let release!: () => void
    const pending = new Promise<void>((done) => { release = done })
    server.use(http.get('*/api/v1/orders/7', async () => { await pending; return HttpResponse.json(envelope(order)) }))
    try {
      await mount()
      await screen.findByText('Loading order')
      release()
      await screen.findByRole('heading', { name: 'Order ORD-7' })
      expect(screen.getByText('Ada Lovelace')).toBeTruthy()
      expect(screen.getByText('Book')).toBeTruthy()
      expect(screen.getAllByText('CONFIRMED').length).toBeGreaterThan(0)
      expect(screen.getAllByText('$37.00').length).toBeGreaterThan(0)
      expect(screen.queryByRole('button', { name: 'Update Status' })).toBeNull()
      expect(screen.getByRole('link', { name: 'View orders' }).getAttribute('href')).toBe('/customers/2/orders')
    } finally { release() }
  })
  it('shows not found for 404 and invalid route IDs', async () => {
    server.use(http.get('*/api/v1/orders/7', () => HttpResponse.json({ detail: 'Missing' }, { status: 404 })))
    await mount()
    await screen.findByText('Order not found')
  })
  it('shows order details when the embedded customer and product are absent', async () => {
    server.use(http.get('*/api/v1/orders/7', () => HttpResponse.json(envelope({ ...order, customer: null, product: null }))))
    await mount()
    await screen.findByRole('heading', { name: 'Order ORD-7' })
    expect(screen.getByText('Customer unavailable')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'View orders' })).toBeNull()
    expect(screen.getByText('Book')).toBeTruthy()
  })
  it('retries server errors and offers status editing to admins', async () => {
    let calls = 0
    useAuthStore().setToken(token(['ADMIN']))
    server.use(http.get('*/api/v1/orders/7', () => ++calls === 1 ? HttpResponse.json({ detail: 'Unavailable' }, { status: 500 }) : HttpResponse.json(envelope(order))))
    await mount()
    await screen.findByText('Unable to load this order.')
    await fireEvent.click(screen.getByRole('button', { name: /retry/i }))
    await screen.findByRole('heading', { name: 'Order ORD-7' })
    expect(screen.getByRole('button', { name: 'Update Status' })).toBeTruthy()
    expect(calls).toBe(2)
  })
  it('does not fetch an invalid ID', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/orders/:id', () => { calls++; return HttpResponse.json(envelope(order)) }))
    await mount('/orders/nope')
    await screen.findByText('Order not found')
    expect(calls).toBe(0)
  })
})
