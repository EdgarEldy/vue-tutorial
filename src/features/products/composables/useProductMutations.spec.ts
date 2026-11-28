import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent } from 'vue'
import * as service from '../service'
import { useCreateProduct, useDeleteProduct, useUpdateProduct } from './useProductMutations'

vi.mock('../service', () => ({ create: vi.fn(), update: vi.fn(), delete: vi.fn() }))
const request = { category_id: 3, product_name: 'Coffee', unit_price: 10 }
const product = { ...request, id: 7, description: '', category_name: 'Food', active: true, images: [] }
let client: QueryClient

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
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

describe('product mutations', () => {
  it('creates a product and invalidates products and categories', async () => {
    vi.mocked(service.create).mockResolvedValue(product)
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const mutation = mountHook(useCreateProduct)
    await expect(mutation.mutateAsync(request)).resolves.toEqual(product)
    expect(service.create).toHaveBeenCalledWith(request, expect.anything())
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['products'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['categories'] })
  })

  it('updates the correct product and invalidates both caches', async () => {
    vi.mocked(service.update).mockResolvedValue(product)
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const mutation = mountHook(useUpdateProduct)
    await expect(mutation.mutateAsync({ id: 7, request })).resolves.toEqual(product)
    expect(service.update).toHaveBeenCalledWith(7, request)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['products'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['categories'] })
  })

  it('deletes the correct product and invalidates both caches only on success', async () => {
    vi.mocked(service.delete).mockRejectedValueOnce(new Error('delete failed')).mockResolvedValueOnce()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const mutation = mountHook(useDeleteProduct)
    await expect(mutation.mutateAsync(7)).rejects.toThrow('delete failed')
    expect(invalidate).not.toHaveBeenCalled()
    await mutation.mutateAsync(7)
    expect(service.delete).toHaveBeenCalledWith(7, expect.anything())
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['products'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['categories'] })
  })
})
