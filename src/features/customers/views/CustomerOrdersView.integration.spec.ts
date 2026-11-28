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
import CustomerOrdersView from './CustomerOrdersView.vue'

const server = setupServer()
const envelope = (data: unknown) => ({ success: true, message: 'OK', timestamp: '2026-01-01T00:00:00Z', data })
const customer = { id: 7, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test', telephone: '+123456789', address: 'London', products: [], total: 42 }
const token = `x.${btoa(JSON.stringify({ sub: 'user', jti: '1', roles: ['CUSTOMER'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
let pinia: ReturnType<typeof createPinia>
let client: QueryClient

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(() => { cleanup(); client.clear(); server.resetHandlers(); vi.unstubAllGlobals() })

describe('customer orders API integration', () => {
  it('fetches the correct customer history with authenticated zero-based pagination', async () => {
    const calls: { page: string | null; size: string | null; authorization: string | null }[] = []
    server.use(
      http.get('*/api/v1/customers/7', () => HttpResponse.json(envelope(customer))),
      http.get('*/api/v1/customers/7/orders', ({ request }) => {
        const url = new URL(request.url)
        const page = Number(url.searchParams.get('page'))
        calls.push({ page: url.searchParams.get('page'), size: url.searchParams.get('size'), authorization: request.headers.get('authorization') })
        return HttpResponse.json(envelope({
          content: [{ id: 11 + page, order_number: `ORD-${11 + page}`, customer, product: {}, quantity: 1, items: [], total_amount: 42, status: 'PENDING' }],
          page, size: 10, totalElements: 11, totalPages: 2,
        }))
      }),
    )
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/customers', name: 'customers', component: CustomerOrdersView },
      { path: '/customers/:id/orders', name: 'customer-orders', component: CustomerOrdersView },
      { path: '/orders/:id', component: CustomerOrdersView },
    ] })
    await router.push('/customers/7/orders')
    await router.isReady()
    render(CustomerOrdersView, { global: {
      plugins: [pinia, createVuetify({ components, directives }), router, [VueQueryPlugin, { queryClient: client }]],
    } })
    expect(await screen.findByText('ORD-11')).toBeTruthy()
    expect(calls[0]).toEqual({ page: '0', size: '10', authorization: `Bearer ${token}` })
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(calls).toContainEqual({ page: '1', size: '10', authorization: `Bearer ${token}` }))
    expect(await screen.findByText('ORD-12')).toBeTruthy()
  })
})
