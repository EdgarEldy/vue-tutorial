import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import CustomersView from './CustomersView.vue'

const mocks = vi.hoisted(() => ({ customers: vi.fn(), deletion: vi.fn() }))
vi.mock('../composables/useCustomers', () => ({ useCustomers: mocks.customers }))
vi.mock('../composables/useCustomerMutations', () => ({ useDeleteCustomer: mocks.deletion }))

const customer = { id: 7, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test', telephone: '+123456789', address: 'London', products: [], total: 25 }
const token = (roles: string[], jti = '1') => `x.${btoa(JSON.stringify({ sub: 'user', jti, roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
let pinia: ReturnType<typeof createPinia>
let data: ReturnType<typeof ref<{ content: typeof customer[]; totalElements: number }>>
let pending: ReturnType<typeof ref<boolean>>
let error: ReturnType<typeof ref<boolean>>
let fetching: ReturnType<typeof ref<boolean>>
let refetch: ReturnType<typeof vi.fn>
let remove: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  data = ref({ content: [customer], totalElements: 11 })
  pending = ref(false)
  error = ref(false)
  fetching = ref(false)
  refetch = vi.fn()
  remove = vi.fn().mockResolvedValue(undefined)
  mocks.customers.mockReturnValue({ data, isPending: pending, isError: error, isFetching: fetching, isPlaceholderData: ref(false), refetch })
  mocks.deletion.mockReturnValue({ mutateAsync: remove, isPending: ref(false) })
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks() })

async function show(roles = ['CUSTOMER']) {
  useAuthStore().setToken(token(roles))
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/customers', name: 'customers', component: CustomersView },
    { path: '/customers/:id', name: 'customer-detail', component: CustomersView },
    { path: '/customers/:id/orders', name: 'customer-orders', component: CustomersView },
  ] })
  await router.push('/customers')
  await router.isReady()
  render(CustomersView, { global: {
    plugins: [pinia, createVuetify({ components, directives }), router],
    stubs: { CustomerFormDialog: true },
  } })
}

describe('customers list', () => {
  it('renders loading, retryable error and empty states', async () => {
    pending.value = true
    await show()
    expect(screen.getByRole('status').textContent).toContain('Loading customers')
    pending.value = false
    error.value = true
    await fireEvent.click(await screen.findByRole('button', { name: /retry/i }))
    expect(refetch).toHaveBeenCalledOnce()
    error.value = false
    data.value = { content: [], totalElements: 0 }
    expect(await screen.findByText('No customers found')).toBeTruthy()
  })

  it('shows customer information and links without admin controls for a customer', async () => {
    await show()
    expect(screen.getByRole('link', { name: 'Ada Lovelace' }).getAttribute('href')).toBe('/customers/7')
    expect(screen.getByText('ada@example.test')).toBeTruthy()
    expect(screen.getByText('$25.00')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'View orders' }).getAttribute('href')).toBe('/customers/7/orders')
    expect(screen.queryByRole('button', { name: /new customer/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /actions for ada/i })).toBeNull()
  })

  it('gates create, edit and delete controls by ADMIN and confirms deletion', async () => {
    await show(['ADMIN'])
    expect(screen.getByRole('button', { name: 'New Customer' })).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: /actions for ada/i }))
    expect(await screen.findByText('Edit')).toBeTruthy()
    await fireEvent.click(screen.getByText('Delete'))
    expect(remove).not.toHaveBeenCalled()
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith(7))
    useAuthStore().clearToken()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'New Customer' })).toBeNull())
  })

  it('paginates and debounces trimmed search, resetting the page', async () => {
    await show()
    const params = mocks.customers.mock.calls[0]?.[0]
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(params.value.page).toBe(1))
    vi.useFakeTimers()
    await fireEvent.update(screen.getByLabelText('Search customers by name'), '  Ada  ')
    expect(params.value).toMatchObject({ page: 0, size: 10, search: '' })
    await vi.advanceTimersByTimeAsync(299)
    expect(params.value.search).toBe('')
    await vi.advanceTimersByTimeAsync(1)
    expect(params.value.search).toBe('Ada')
  })

  it('clears the search and cancels an outstanding debounce when the session changes', async () => {
    await show()
    const params = mocks.customers.mock.calls[0]?.[0]
    await fireEvent.update(screen.getByLabelText('Search customers by name'), 'Old search')
    await new Promise((resolve) => setTimeout(resolve, 350))
    expect(params.value.search).toBe('Old search')
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(params.value.page).toBe(1))
    vi.useFakeTimers()
    await fireEvent.update(screen.getByLabelText('Search customers by name'), 'Private pending search')
    await vi.advanceTimersByTimeAsync(150)
    useAuthStore().setToken(token(['CUSTOMER'], 'new-session'))
    await vi.advanceTimersByTimeAsync(400)
    expect((screen.getByLabelText('Search customers by name') as HTMLInputElement).value).toBe('')
    expect(params.value).toMatchObject({ page: 0, size: 10, search: '' })
  })

  it('keeps a conflicting deletion open and reloads the customer before retry', async () => {
    remove.mockRejectedValueOnce(new AppError('CONFLICT', 409, 'Customer changed')).mockResolvedValueOnce(undefined)
    refetch.mockResolvedValue({ isSuccess: true, data: { content: [{ ...customer, first_name: 'Updated' }], totalElements: 1 } })
    await show(['ADMIN'])
    await fireEvent.click(screen.getByRole('button', { name: /actions for ada/i }))
    await fireEvent.click(await screen.findByText('Delete'))
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Customer changed')).toBeTruthy()
    expect(refetch).not.toHaveBeenCalled()
    await fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(refetch).toHaveBeenCalledOnce())
    expect(await screen.findByText('Delete Updated Lovelace?')).toBeTruthy()
    expect(screen.queryByText('Customer changed')).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(2))
    expect(remove).toHaveBeenLastCalledWith(7)
  })

  it('closes the deletion dialog if reload shows the customer disappeared', async () => {
    remove.mockRejectedValue(new AppError('CONFLICT', 409, 'Customer changed'))
    refetch.mockResolvedValue({ isSuccess: true, data: { content: [], totalElements: 0 } })
    await show(['ADMIN'])
    await fireEvent.click(screen.getByRole('button', { name: /actions for ada/i }))
    await fireEvent.click(await screen.findByText('Delete'))
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await fireEvent.click(await screen.findByRole('button', { name: 'Reload' }))
    expect(await screen.findByText('This customer is no longer on the current page.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull()
  })

  it('keeps a conflicting deletion open if reload fails', async () => {
    remove.mockRejectedValue(new AppError('CONFLICT', 409, 'Customer changed'))
    refetch.mockResolvedValue({ isSuccess: false, data: undefined })
    await show(['ADMIN'])
    await fireEvent.click(screen.getByRole('button', { name: /actions for ada/i }))
    await fireEvent.click(await screen.findByText('Delete'))
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await fireEvent.click(await screen.findByRole('button', { name: 'Reload' }))
    expect(await screen.findByText('Unable to reload customers. Please try again.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
  })
})
