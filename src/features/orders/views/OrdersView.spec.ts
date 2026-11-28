import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { useAuthStore } from '@/stores/auth'
import OrdersView from './OrdersView.vue'

const order = { id: 7, order_number: 'ORD-7', status: 'CONFIRMED', customer: { id: 2, first_name: 'Ada', last_name: 'Lovelace', email: 'a@example.test', telephone: '123', address: 'London' }, product: { id: 3 }, quantity: 1, total_amount: 37, items: [] }
const page = (content: unknown[], total = content.length) => ({ content, page: 0, size: 10, totalElements: total, totalPages: Math.ceil(total / 10) })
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
async function mount() {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/orders', name: 'orders', component: OrdersView },
    { path: '/orders/:id', name: 'order-detail', component: { template: '<div />' } },
  ] })
  await router.push('/orders')
  await router.isReady()
  return render(OrdersView, { global: {
    plugins: [pinia, router, createVuetify({ components, directives }), [VueQueryPlugin, { queryClient: client }]],
    stubs: { OrderFormDialog: true, OrderStatusDialog: true },
  } })
}
describe('orders list', () => {
  it('shows loading and empty states', async () => {
    let release!: () => void
    const pending = new Promise<void>((done) => { release = done })
    server.use(http.get('*/api/v1/orders', async () => { await pending; return HttpResponse.json(envelope(page([]))) }))
    try {
      await mount()
      await screen.findByText('Loading orders')
      release()
      await screen.findByText('No orders found')
    } finally { release() }
  })
  it('retries an API error', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/orders', () => ++calls === 1 ? HttpResponse.json({ detail: 'Unavailable' }, { status: 500 }) : HttpResponse.json(envelope(page([])))))
    await mount()
    await screen.findByText('Unable to load orders.')
    await fireEvent.click(screen.getByRole('button', { name: /retry/i }))
    await screen.findByText('No orders found')
    expect(calls).toBe(2)
  })
  it('renders the flat order and requests the next server page for a non-admin', async () => {
    const pages: string[] = []
    server.use(http.get('*/api/v1/orders', ({ request }) => {
      pages.push(new URL(request.url).searchParams.get('page') ?? '')
      return HttpResponse.json(envelope(page([order], 11)))
    }))
    await mount()
    await screen.findByRole('link', { name: 'ORD-7' })
    expect(screen.getByText('Ada Lovelace')).toBeTruthy()
    expect(screen.getByText('CONFIRMED')).toBeTruthy()
    expect(screen.getByText('$37.00')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'New Order' })).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(pages).toContain('1'))
    expect(pages[0]).toBe('0')
  })
  it('renders and searches orders without an embedded customer', async () => {
    server.use(http.get('*/api/v1/orders', () => HttpResponse.json(envelope(page([order, { ...order, id: 8, order_number: 'ORD-8', customer: null, product: null }])))))
    await mount()
    await screen.findByRole('link', { name: 'ORD-8' })
    expect(screen.getByText('Customer unavailable')).toBeTruthy()
    await fireEvent.update(screen.getByLabelText('Search this page'), 'ORD-8')
    expect(screen.queryByRole('link', { name: 'ORD-7' })).toBeNull()
    expect(screen.getByRole('link', { name: 'ORD-8' })).toBeTruthy()
  })
  it('offers creation to administrators', async () => {
    useAuthStore().setToken(token(['ADMIN']))
    server.use(http.get('*/api/v1/orders', () => HttpResponse.json(envelope(page([])))))
    await mount()
    await screen.findByText('No orders found')
    expect(screen.getByRole('button', { name: 'New Order' })).toBeTruthy()
  })
  it('returns to the previous page after deleting the final row', async () => {
    useAuthStore().setToken(token(['ADMIN']))
    let deleted = false
    const requested: number[] = []
    const firstPage = Array.from({ length: 10 }, (_, index) => ({ ...order, id: index + 10, order_number: `ORD-${index + 10}` }))
    server.use(
      http.get('*/api/v1/orders', ({ request }) => {
        const index = Number(new URL(request.url).searchParams.get('page'))
        requested.push(index)
        const content = index === 0 ? firstPage : deleted ? [] : [order]
        return HttpResponse.json(envelope({ ...page(content, deleted ? 10 : 11), page: index }))
      }),
      http.delete('*/api/v1/orders/7', () => { deleted = true; return new HttpResponse(null, { status: 204 }) }),
    )
    await mount()
    await screen.findByRole('link', { name: 'ORD-10' })
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await screen.findByRole('link', { name: 'ORD-7' })
    await fireEvent.click(screen.getByRole('button', { name: 'Actions for ORD-7' }))
    await fireEvent.click(await screen.findByText('Delete'))
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(requested[requested.length - 1]).toBe(0))
    await screen.findByRole('link', { name: 'ORD-10' })
    expect(deleted).toBe(true)
  })
  it.each([
    [['ADMIN'], true],
    [['CUSTOMER'], false],
  ])('restricts row mutations for roles %j', async (roles, allowed) => {
    useAuthStore().setToken(token(roles))
    server.use(http.get('*/api/v1/orders', () => HttpResponse.json(envelope(page([order])))))
    await mount()
    await screen.findByRole('link', { name: 'ORD-7' })
    await fireEvent.click(screen.getByRole('button', { name: 'Actions for ORD-7' }))
    await screen.findByText('View details')
    for (const action of ['Edit', 'Update status', 'Delete']) {
      expect(Boolean(screen.queryByText(action))).toBe(allowed)
    }
  })
})
