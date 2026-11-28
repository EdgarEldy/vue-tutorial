import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { AppError } from '@/types/api'
import CustomerOrdersView from './CustomerOrdersView.vue'

const mocks = vi.hoisted(() => ({ customer: vi.fn(), orders: vi.fn() }))
vi.mock('../composables/useCustomers', () => ({ useCustomer: mocks.customer, useCustomerOrders: mocks.orders }))
const customer = { id: 7, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test', telephone: '+123456789' }
const order = { id: 11, order_number: 'ORD-11', items: [{}, {}], total_amount: 42, status: 'PENDING' }
const state = (data: unknown) => ({
  data: ref(data), error: ref<Error | null>(null), isPending: ref(false), isError: ref(false),
  isFetching: ref(false), isPlaceholderData: ref(false), refetch: vi.fn(),
})
let detail: ReturnType<typeof state>
let orders: ReturnType<typeof state>

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  setActivePinia(createPinia())
  detail = state(customer)
  orders = state({ content: [order], totalElements: 11 })
  mocks.customer.mockReturnValue(detail)
  mocks.orders.mockReturnValue(orders)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks() })

async function show(path = '/customers/7/orders') {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/customers', name: 'customers', component: CustomerOrdersView },
    { path: '/customers/:id/orders', name: 'customer-orders', component: CustomerOrdersView },
    { path: '/orders/:id', component: CustomerOrdersView },
  ] })
  await router.push(path)
  await router.isReady()
  render(CustomerOrdersView, { global: { plugins: [createVuetify({ components, directives }), router] } })
  return router
}

describe('customer orders', () => {
  it('renders loading, errors with retry for both queries, and an empty state', async () => {
    orders.isPending.value = true
    await show()
    expect(screen.getByRole('status').textContent).toContain('Loading customer orders')
    orders.isPending.value = false
    orders.isError.value = true
    await fireEvent.click(await screen.findByRole('button', { name: /retry/i }))
    expect(orders.refetch).toHaveBeenCalledOnce()
    expect(detail.refetch).toHaveBeenCalledOnce()
    orders.isError.value = false
    orders.data.value = { content: [], totalElements: 0 }
    expect(await screen.findByText('No orders found')).toBeTruthy()
  })

  it.each(['customer', 'orders'])('shows not found when %s returns 404', async (source) => {
    const target = source === 'customer' ? detail : orders
    target.error.value = new AppError('NOT_FOUND', 404, 'Missing')
    target.isError.value = true
    await show()
    expect(screen.getByText('Customer not found')).toBeTruthy()
  })

  it.each(['customer', 'orders'])('prioritizes %s failure over the other pending request', async (source) => {
    const failed = source === 'customer' ? detail : orders
    const pending = source === 'customer' ? orders : detail
    failed.error.value = new AppError('SERVER', 500, 'Unavailable')
    failed.isError.value = true
    pending.isPending.value = true
    await show()
    expect(screen.getByText('Unable to load customer orders.')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: /retry/i }))
    expect(detail.refetch).toHaveBeenCalledOnce()
    expect(orders.refetch).toHaveBeenCalledOnce()
  })

  it.each(['customer', 'orders'])('prioritizes %s 404 over the other pending request', async (source) => {
    const failed = source === 'customer' ? detail : orders
    const pending = source === 'customer' ? orders : detail
    failed.error.value = new AppError('NOT_FOUND', 404, 'Missing')
    failed.isError.value = true
    pending.isPending.value = true
    await show()
    expect(screen.getByText('Customer not found')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('rejects invalid customer ids before rendering history', async () => {
    await show('/customers/abc/orders')
    expect(screen.getByText('Customer not found')).toBeTruthy()
    expect(mocks.orders.mock.calls[0]?.[0].value).toBeNull()
  })

  it('renders order history and navigates to the order detail', async () => {
    await show()
    expect(screen.getByText('Ada Lovelace')).toBeTruthy()
    expect(screen.getByText('ORD-11')).toBeTruthy()
    expect(screen.getByText('$42.00')).toBeTruthy()
    expect(screen.getByText('PENDING')).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: 'Actions for order ORD-11' }))
    expect((await screen.findByText('View details')).closest('a')?.getAttribute('href')).toBe('/orders/11')
  })

  it('requests zero-based pages and resets page on customer change', async () => {
    const router = await show()
    const id = mocks.orders.mock.calls[0]?.[0]
    const params = mocks.orders.mock.calls[0]?.[1]
    expect(id.value).toBe(7)
    expect(params.value).toEqual({ page: 0, size: 10 })
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(params.value.page).toBe(1))
    await router.push('/customers/8/orders')
    await waitFor(() => expect(id.value).toBe(8))
    expect(params.value.page).toBe(0)
  })
})
