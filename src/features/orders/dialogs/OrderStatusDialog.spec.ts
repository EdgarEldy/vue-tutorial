import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { useAuthStore } from '@/stores/auth'
import OrderStatusDialog from './OrderStatusDialog.vue'

const order = { id: 7, order_number: 'ORD-7', status: 'PENDING' as const, customer: { id: 2, first_name: 'Ada', last_name: 'Lovelace', email: 'a@example.test', telephone: '123', address: 'London' }, product: { id: 3, product_name: 'Book', unit_price: 10, description: '', category_id: 1, category_name: 'Books', active: true, images: [] }, quantity: 1, total_amount: 10, items: [] }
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
  useAuthStore().setToken(token(['ADMIN']))
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  server.use(http.get('*/api/v1/orders/7', () => HttpResponse.json(envelope(order))))
})
afterEach(() => { cleanup(); client.clear(); useAuthStore().clearToken(); server.resetHandlers(); vi.unstubAllGlobals() })
function mount() {
  return render(OrderStatusDialog, { props: { modelValue: true, order }, global: {
    plugins: [pinia, createVuetify({ components, directives }), [VueQueryPlugin, { queryClient: client }]],
  } })
}
describe('order status dialog', () => {
  it('submits the selected status and closes on success', async () => {
    let body: unknown
    server.use(http.patch('*/api/v1/orders/7/status', async ({ request }) => { body = await request.json(); return HttpResponse.json(envelope({ ...order, status: 'CONFIRMED' })) }))
    const view = mount()
    await fireEvent.mouseDown(screen.getAllByRole('combobox')[0]!)
    await fireEvent.click(await screen.findByText('CONFIRMED'))
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(body).toEqual({ status: 'CONFIRMED' }))
    await waitFor(() => expect(view.emitted('update:modelValue')).toEqual([[false]]))
  })
  it('shows a 422 business error without closing', async () => {
    server.use(http.patch('*/api/v1/orders/7/status', () => HttpResponse.json({ detail: 'Transition rejected' }, { status: 422 })))
    const view = mount()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Transition rejected')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })
  it('does not expose Save to non-admin users', () => {
    useAuthStore().setToken(token(['CUSTOMER']))
    mount()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })
})
