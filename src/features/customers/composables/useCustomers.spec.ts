import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent, nextTick, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import * as service from '../service'
import { useCustomer, useCustomerOrders, useCustomers } from './useCustomers'

vi.mock('../service', () => ({ getAll: vi.fn(), getById: vi.fn(), getOrders: vi.fn() }))
const customer = { id: 7, first_name: 'Ada', last_name: 'Lovelace', telephone: '+123456789', email: 'ada@example.test', address: 'London', products: [], total: 0 }
const page = { content: [customer], page: 0, size: 10, totalElements: 1, totalPages: 1 }
const orderPage = { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }
const token = (jti: string) => `x.${btoa(JSON.stringify({ sub: jti, jti, roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
let client: QueryClient

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
})
afterEach(() => { cleanup(); client.clear(); useAuthStore().clearToken() })

function mountHook<T>(hook: () => T): T {
  let result: T | undefined
  render(defineComponent({ setup() { result = hook(); return () => null } }), {
    global: { plugins: [[VueQueryPlugin, { queryClient: client }]] },
  })
  if (result === undefined) throw new Error('Composable was not mounted')
  return result
}

describe('customer queries', () => {
  it('disables customer requests until authenticated, then exposes loading, data and refetch', async () => {
    let resolve!: (value: typeof page) => void
    vi.mocked(service.getAll).mockReturnValueOnce(new Promise((done) => { resolve = done })).mockResolvedValue(page)
    const params = ref({ page: 0, size: 10, search: 'Ada' })
    const query = mountHook(() => useCustomers(params))
    await nextTick()
    expect(service.getAll).not.toHaveBeenCalled()
    useAuthStore().setToken(token('one'))
    await waitFor(() => expect(service.getAll).toHaveBeenCalledWith(params.value))
    expect(query.isLoading.value).toBe(true)
    resolve(page)
    await waitFor(() => expect(query.data.value).toEqual(page))
    expect(query.isLoading.value).toBe(false)
    await query.refetch()
    expect(service.getAll).toHaveBeenCalledTimes(2)
    params.value = { page: 1, size: 10, search: 'Grace' }
    await waitFor(() => expect(service.getAll).toHaveBeenLastCalledWith(params.value))
  })

  it('exposes an error without data when the request fails', async () => {
    useAuthStore().setToken(token('one'))
    vi.mocked(service.getAll).mockRejectedValue(new Error('offline'))
    const query = mountHook(() => useCustomers(ref({ page: 0, size: 10 })))
    await waitFor(() => expect(query.isError.value).toBe(true))
    expect(query.data.value).toBeUndefined()
  })

  it('loads details and orders only for valid ids, and tracks orders pagination', async () => {
    useAuthStore().setToken(token('one'))
    vi.mocked(service.getById).mockResolvedValue(customer)
    vi.mocked(service.getOrders).mockResolvedValue(orderPage)
    const id = ref<number | null>(null)
    const params = ref({ page: 0, size: 10 })
    const detail = mountHook(() => useCustomer(id))
    const orders = mountHook(() => useCustomerOrders(id, params))
    await nextTick()
    expect(service.getById).not.toHaveBeenCalled()
    expect(service.getOrders).not.toHaveBeenCalled()
    id.value = 7
    await waitFor(() => expect(detail.data.value).toEqual(customer))
    await waitFor(() => expect(orders.data.value).toEqual(orderPage))
    expect(service.getById).toHaveBeenCalledWith(7)
    expect(service.getOrders).toHaveBeenCalledWith(7, { page: 0, size: 10 })
    params.value = { page: 1, size: 10 }
    await waitFor(() => expect(service.getOrders).toHaveBeenLastCalledWith(7, { page: 1, size: 10 }))
    await orders.refetch()
    expect(service.getOrders).toHaveBeenCalledTimes(3)
  })

  it('never displays the previous session list, detail or orders while the new session loads', async () => {
    useAuthStore().setToken(token('one'))
    vi.mocked(service.getAll).mockResolvedValueOnce(page).mockReturnValueOnce(new Promise(() => {}))
    vi.mocked(service.getById).mockResolvedValueOnce(customer).mockReturnValueOnce(new Promise(() => {}))
    vi.mocked(service.getOrders).mockResolvedValueOnce(orderPage).mockReturnValueOnce(new Promise(() => {}))
    const list = mountHook(() => useCustomers(ref({ page: 0, size: 10 })))
    const detail = mountHook(() => useCustomer(ref(7)))
    const orders = mountHook(() => useCustomerOrders(ref(7), ref({ page: 0, size: 10 })))
    await waitFor(() => expect(list.data.value).toEqual(page))
    await waitFor(() => expect(detail.data.value).toEqual(customer))
    await waitFor(() => expect(orders.data.value).toEqual(orderPage))
    useAuthStore().setToken(token('two'))
    await waitFor(() => expect(service.getAll).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(service.getById).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(service.getOrders).toHaveBeenCalledTimes(2))
    expect(list.data.value).toBeUndefined()
    expect(detail.data.value).toBeUndefined()
    expect(orders.data.value).toBeUndefined()
  })

  it('does not reuse another customer order history as placeholder', async () => {
    useAuthStore().setToken(token('one'))
    vi.mocked(service.getOrders).mockResolvedValueOnce(orderPage).mockReturnValueOnce(new Promise(() => {}))
    const id = ref<number | null>(7)
    const query = mountHook(() => useCustomerOrders(id, ref({ page: 0, size: 10 })))
    await waitFor(() => expect(query.data.value).toEqual(orderPage))
    id.value = 8
    await waitFor(() => expect(service.getOrders).toHaveBeenCalledTimes(2))
    expect(query.data.value).toBeUndefined()
  })

  it('clears visible query data and stops requests after logout', async () => {
    useAuthStore().setToken(token('one'))
    vi.mocked(service.getAll).mockResolvedValue(page)
    const query = mountHook(() => useCustomers(ref({ page: 0, size: 10 })))
    await waitFor(() => expect(query.data.value).toEqual(page))
    useAuthStore().clearToken()
    await waitFor(() => expect(query.data.value).toBeUndefined())
    expect(service.getAll).toHaveBeenCalledTimes(1)
  })
})
