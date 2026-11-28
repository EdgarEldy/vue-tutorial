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
import CustomersView from './CustomersView.vue'

const server = setupServer()
const customer = { id: 7, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test', telephone: '+123456789', address: 'London', products: [], total: 25 }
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

describe('customer list API integration', () => {
  it('sends authenticated pagination and debounced search through to the API', async () => {
    const calls: { page: string | null; size: string | null; search: string | null; authorization: string | null }[] = []
    server.use(http.get('*/api/v1/customers', ({ request }) => {
      const url = new URL(request.url)
      calls.push({
        page: url.searchParams.get('page'), size: url.searchParams.get('size'),
        search: url.searchParams.get('search'), authorization: request.headers.get('authorization'),
      })
      return HttpResponse.json({ success: true, message: 'OK', timestamp: '2026-01-01T00:00:00Z', data: {
        content: [customer], page: Number(url.searchParams.get('page')), size: 10, totalElements: 11, totalPages: 2,
      } })
    }))
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/customers', name: 'customers', component: CustomersView },
      { path: '/customers/:id', name: 'customer-detail', component: CustomersView },
      { path: '/customers/:id/orders', name: 'customer-orders', component: CustomersView },
    ] })
    await router.push('/customers')
    await router.isReady()
    render(CustomersView, { global: {
      plugins: [pinia, createVuetify({ components, directives }), router, [VueQueryPlugin, { queryClient: client }]],
      stubs: { CustomerFormDialog: true },
    } })
    await screen.findByRole('link', { name: 'Ada Lovelace' })
    expect(calls[0]).toEqual({ page: '0', size: '10', search: null, authorization: `Bearer ${token}` })
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(calls.some((call) => call.page === '1')).toBe(true))
    await fireEvent.update(screen.getByLabelText('Search customers by name'), '  Ada  ')
    await waitFor(() => expect(calls.some((call) => call.page === '0' && call.search === 'Ada')).toBe(true))
    expect(calls.some((call) => call.search === '  Ada  ')).toBe(false)
  })

  it('does not send an old or pending search with a replacement session', async () => {
    const newToken = `x.${btoa(JSON.stringify({ sub: 'other', jti: '2', roles: ['CUSTOMER'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
    const calls: { page: string | null; search: string | null; authorization: string | null }[] = []
    server.use(http.get('*/api/v1/customers', ({ request }) => {
      const url = new URL(request.url)
      calls.push({ page: url.searchParams.get('page'), search: url.searchParams.get('search'), authorization: request.headers.get('authorization') })
      return HttpResponse.json({ success: true, message: 'OK', timestamp: '2026-01-01T00:00:00Z', data: {
        content: [customer], page: Number(url.searchParams.get('page')), size: 10, totalElements: 11, totalPages: 2,
      } })
    }))
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/customers', name: 'customers', component: CustomersView },
      { path: '/customers/:id', name: 'customer-detail', component: CustomersView },
      { path: '/customers/:id/orders', name: 'customer-orders', component: CustomersView },
    ] })
    await router.push('/customers')
    await router.isReady()
    render(CustomersView, { global: {
      plugins: [pinia, createVuetify({ components, directives }), router, [VueQueryPlugin, { queryClient: client }]],
      stubs: { CustomerFormDialog: true },
    } })
    await screen.findByRole('link', { name: 'Ada Lovelace' })
    await fireEvent.update(screen.getByLabelText('Search customers by name'), 'Old search')
    await waitFor(() => expect(calls.some((call) => call.search === 'Old search')).toBe(true))
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(calls.some((call) => call.page === '1')).toBe(true))
    await fireEvent.update(screen.getByLabelText('Search customers by name'), 'Private pending search')
    useAuthStore().setToken(newToken)
    await waitFor(() => expect(calls.some((call) => call.authorization === `Bearer ${newToken}`)).toBe(true))
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect((screen.getByLabelText('Search customers by name') as HTMLInputElement).value).toBe('')
    expect(calls.filter((call) => call.authorization === `Bearer ${newToken}`)).toEqual([
      { page: '0', search: null, authorization: `Bearer ${newToken}` },
    ])
    expect(calls.some((call) => call.search === 'Private pending search')).toBe(false)
  })
})
