import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { AppError } from '@/types/api'
import CustomerDetailView from './CustomerDetailView.vue'

const mocks = vi.hoisted(() => ({ customer: vi.fn() }))
vi.mock('../composables/useCustomers', () => ({ useCustomer: mocks.customer }))
const customer = {
  id: 7, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test',
  telephone: '+123456789', address: 'London', total: 50,
  products: [
    { order_id: 11, product_id: 3, product_name: 'Coffee', unit_price: 10, quantity: 2, total: 20 },
    { order_id: 12, product_id: 3, product_name: 'Coffee', unit_price: 10, quantity: 3, total: 30 },
  ],
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  setActivePinia(createPinia())
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks() })

async function show(path: string, result: Record<string, unknown>) {
  mocks.customer.mockReturnValue(result)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/customers', name: 'customers', component: CustomerDetailView },
    { path: '/customers/:id', name: 'customer-detail', component: CustomerDetailView },
    { path: '/customers/:id/orders', name: 'customer-orders', component: CustomerDetailView },
  ] })
  await router.push(path)
  await router.isReady()
  render(CustomerDetailView, { global: { plugins: [createVuetify({ components, directives }), router] } })
}
const result = (overrides = {}) => ({ data: ref(undefined), error: ref(null), isPending: ref(false), isError: ref(false), refetch: vi.fn(), ...overrides })

describe('customer detail', () => {
  it('renders loading and a retryable error', async () => {
    const pending = ref(true)
    const error = ref(false)
    const refetch = vi.fn()
    await show('/customers/7', result({ isPending: pending, isError: error, refetch }))
    expect(screen.getByRole('status').textContent).toContain('Loading customer')
    pending.value = false
    error.value = true
    await fireEvent.click(await screen.findByRole('button', { name: /retry/i }))
    expect(refetch).toHaveBeenCalledOnce()
  })

  it('shows not found for an invalid id or a 404', async () => {
    await show('/customers/abc', result({ isPending: ref(true) }))
    expect(screen.getByText('Customer not found')).toBeTruthy()
    expect(mocks.customer.mock.calls[0]?.[0].value).toBeNull()
    cleanup()
    await show('/customers/7', result({ error: ref(new AppError('NOT_FOUND', 404, 'Missing')), isError: ref(true) }))
    expect(screen.getByText('Customer not found')).toBeTruthy()
  })

  it('displays the details and one ordered product row per order, even for the same product', async () => {
    await show('/customers/7', result({ data: ref(customer) }))
    expect(screen.getByText('Ada Lovelace')).toBeTruthy()
    expect(screen.getByText('ada@example.test')).toBeTruthy()
    expect(screen.getByText('London')).toBeTruthy()
    expect(screen.getByText('Total: $50.00')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'View orders' }).getAttribute('href')).toBe('/customers/7/orders')
    const rows = screen.getAllByRole('row').filter((row) => within(row).queryByText('Coffee'))
    expect(rows).toHaveLength(2)
    expect(rows[0]?.textContent).toContain('11')
    expect(rows[1]?.textContent).toContain('12')
    expect(rows[0]?.textContent).toContain('$20.00')
    expect(rows[1]?.textContent).toContain('$30.00')
  })

  it('shows the empty ordered-products state and zero total', async () => {
    await show('/customers/7', result({ data: ref({ ...customer, products: [], total: 0 }) }))
    expect(screen.getByText('No ordered products')).toBeTruthy()
    expect(screen.getByText('Total: $0.00')).toBeTruthy()
  })
})
