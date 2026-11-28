import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent, nextTick, ref } from 'vue'
import * as service from '../service'
import { useProduct, useProducts } from './useProducts'

vi.mock('../service', () => ({ getAll: vi.fn(), getById: vi.fn() }))
const item = { id: 7, product_name: 'Coffee', unit_price: 10, description: '', category_id: 3, category_name: 'Food', active: true, images: [] }
const page = { content: [item], page: 0, size: 10, totalElements: 1, totalPages: 1 }
let client: QueryClient

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
})
afterEach(() => { cleanup(); client.clear() })

function mountHook<T>(hook: () => T): T {
  let result: T | undefined
  render(defineComponent({ setup() { result = hook(); return () => null } }), {
    global: { plugins: [[VueQueryPlugin, { queryClient: client }]] },
  })
  if (result === undefined) throw new Error('Composable was not mounted')
  return result
}

describe('product queries', () => {
  it('exposes loading and resolved data, and refetches the same filters', async () => {
    let resolve: (value: typeof page) => void = () => { throw new Error('Promise was not initialized') }
    vi.mocked(service.getAll).mockReturnValueOnce(new Promise((done) => { resolve = done })).mockResolvedValue(page)
    const params = ref({ page: 0, size: 10, productName: 'Coffee', categoryId: 3, minPrice: 1, maxPrice: 20 })
    const query = mountHook(() => useProducts(params))
    expect(query.isLoading.value).toBe(true)
    resolve(page)
    await waitFor(() => expect(query.data.value).toEqual(page))
    expect(query.isLoading.value).toBe(false)
    await query.refetch()
    expect(service.getAll).toHaveBeenCalledTimes(2)
    expect(service.getAll).toHaveBeenLastCalledWith(params.value)
  })

  it('reloads for changed filters and keeps their separate cache keys', async () => {
    vi.mocked(service.getAll).mockResolvedValue(page)
    const params = ref({ page: 0, size: 10, productName: '' })
    mountHook(() => useProducts(params))
    await waitFor(() => expect(service.getAll).toHaveBeenCalledTimes(1))
    params.value = { page: 1, size: 10, productName: 'tea' }
    await waitFor(() => expect(service.getAll).toHaveBeenCalledWith(params.value))
  })

  it('exposes an error when the request fails', async () => {
    vi.mocked(service.getAll).mockRejectedValue(new Error('offline'))
    const query = mountHook(() => useProducts(ref({ page: 0, size: 10 })))
    await waitFor(() => expect(query.isError.value).toBe(true))
    expect(query.data.value).toBeUndefined()
  })

  it('only requests valid detail ids and reacts to a route change', async () => {
    vi.mocked(service.getById).mockResolvedValue(item)
    const id = ref<number | null>(null)
    const query = mountHook(() => useProduct(id))
    await nextTick()
    expect(service.getById).not.toHaveBeenCalled()
    id.value = 7
    await waitFor(() => expect(query.data.value).toEqual(item))
    expect(service.getById).toHaveBeenCalledWith(7)
  })
})
