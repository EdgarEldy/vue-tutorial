import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent, nextTick, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import * as service from '../service'
import { useOrder, useOrders } from './useOrders'
import type { OrderResponse } from '../types'

vi.mock('../service', () => ({ getOrders: vi.fn(), getOrder: vi.fn() }))
const token = (jti: string) => `x.${btoa(JSON.stringify({ sub: jti, jti, roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const order: OrderResponse = { id: 7, order_number: 'ORD-7', status: 'PENDING', customer: { id: 2, first_name: 'Ada', last_name: 'Lovelace', telephone: '123', email: 'a@example.test', address: 'London' }, product: { id: 3, product_name: 'Book', unit_price: 10, description: '', category_id: 1, category_name: 'Books', active: true, images: [] }, quantity: 1, total_amount: 17, items: [] }
const page = { content: [order], page: 0, size: 10, totalElements: 1, totalPages: 1 }
let client: QueryClient
beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(() => { cleanup(); client.clear(); useAuthStore().clearToken() })
function mountHook<T>(hook: () => T): T {
  let result!: T
  render(defineComponent({ setup() { result = hook(); return () => null } }), { global: { plugins: [[VueQueryPlugin, { queryClient: client }]] } })
  return result
}

describe('session order queries', () => {
  it('loads the requested page after authentication, tracks pagination and refetches', async () => {
    let resolve!: (value: typeof page) => void
    vi.mocked(service.getOrders).mockReturnValueOnce(new Promise((done) => { resolve = done })).mockResolvedValue(page)
    const params = ref({ page: 0, size: 10 })
    const query = mountHook(() => useOrders(params))
    await nextTick()
    expect(service.getOrders).not.toHaveBeenCalled()
    useAuthStore().setToken(token('one'))
    await waitFor(() => expect(service.getOrders).toHaveBeenCalledWith({ page: 0, size: 10 }))
    expect(query.isLoading.value).toBe(true)
    resolve(page)
    await waitFor(() => expect(query.data.value).toEqual(page))
    expect(query.isLoading.value).toBe(false)
    await query.refetch()
    expect(service.getOrders).toHaveBeenCalledTimes(2)
    params.value = { page: 1, size: 10 }
    await waitFor(() => expect(service.getOrders).toHaveBeenLastCalledWith({ page: 1, size: 10 }))
  })

  it('reports list and detail errors, and only fetches valid detail IDs', async () => {
    useAuthStore().setToken(token('one'))
    vi.mocked(service.getOrders).mockRejectedValue(new Error('offline'))
    vi.mocked(service.getOrder).mockRejectedValue(new Error('missing'))
    const id = ref<number | null>(null)
    const list = mountHook(() => useOrders(ref({ page: 0, size: 10 })))
    const detail = mountHook(() => useOrder(id))
    await waitFor(() => expect(list.isError.value).toBe(true))
    expect(service.getOrder).not.toHaveBeenCalled()
    id.value = -1
    await nextTick()
    expect(service.getOrder).not.toHaveBeenCalled()
    id.value = 7
    await waitFor(() => expect(detail.isError.value).toBe(true))
    expect(service.getOrder).toHaveBeenCalledWith(7)
  })

  it('does not show list or detail from a replaced session', async () => {
    useAuthStore().setToken(token('one'))
    vi.mocked(service.getOrders).mockResolvedValueOnce(page).mockReturnValueOnce(new Promise(() => {}))
    vi.mocked(service.getOrder).mockResolvedValueOnce(order).mockReturnValueOnce(new Promise(() => {}))
    const list = mountHook(() => useOrders(ref({ page: 0, size: 10 })))
    const detail = mountHook(() => useOrder(ref(7)))
    await waitFor(() => expect(list.data.value).toEqual(page))
    await waitFor(() => expect(detail.data.value).toEqual(order))
    useAuthStore().setToken(token('two'))
    await waitFor(() => expect(service.getOrders).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(service.getOrder).toHaveBeenCalledTimes(2))
    expect(list.data.value).toBeUndefined()
    expect(detail.data.value).toBeUndefined()
    useAuthStore().clearToken()
    await waitFor(() => expect(list.data.value).toBeUndefined())
  })
})
