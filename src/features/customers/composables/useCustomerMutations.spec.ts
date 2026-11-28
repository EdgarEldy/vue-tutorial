import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent } from 'vue'
import * as service from '../service'
import { useCreateCustomer, useDeleteCustomer, useUpdateCustomer } from './useCustomerMutations'

vi.mock('../service', () => ({ create: vi.fn(), update: vi.fn(), delete: vi.fn() }))
const request = { first_name: 'Ada', last_name: 'Lovelace', telephone: '+123456789', email: 'ada@example.test', address: 'London' }
const customer = { ...request, id: 7, products: [], total: 0 }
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

describe('customer mutations', () => {
  it('creates and invalidates customer queries only after success', async () => {
    vi.mocked(service.create).mockRejectedValueOnce(new Error('duplicate')).mockResolvedValueOnce(customer)
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const mutation = mountHook(useCreateCustomer)
    await expect(mutation.mutateAsync(request)).rejects.toThrow('duplicate')
    expect(invalidate).not.toHaveBeenCalled()
    await expect(mutation.mutateAsync(request)).resolves.toEqual(customer)
    expect(service.create).toHaveBeenCalledWith(request, expect.anything())
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['customers'] })
  })

  it('updates the correct customer and invalidates all customer query variants', async () => {
    vi.mocked(service.update).mockRejectedValueOnce(new Error('duplicate')).mockResolvedValueOnce(customer)
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const mutation = mountHook(useUpdateCustomer)
    await expect(mutation.mutateAsync({ id: 7, request })).rejects.toThrow('duplicate')
    expect(invalidate).not.toHaveBeenCalled()
    await expect(mutation.mutateAsync({ id: 7, request })).resolves.toEqual(customer)
    expect(service.update).toHaveBeenCalledWith(7, request)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['customers'] })
  })

  it('deletes the correct customer and invalidates only after success', async () => {
    vi.mocked(service.delete).mockRejectedValueOnce(new Error('missing')).mockResolvedValueOnce()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const mutation = mountHook(useDeleteCustomer)
    await expect(mutation.mutateAsync(7)).rejects.toThrow('missing')
    expect(invalidate).not.toHaveBeenCalled()
    await mutation.mutateAsync(7)
    expect(service.delete).toHaveBeenCalledWith(7, expect.anything())
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['customers'] })
  })

  it('marks list, detail and order caches stale without invalidating unrelated data', async () => {
    vi.mocked(service.update).mockResolvedValue(customer)
    const keys = [
      ['customers', 'session-a', 'list', { page: 0, size: 10 }],
      ['customers', 'session-a', 'detail', 7],
      ['customers', 'session-b', 'orders', 7, { page: 0, size: 10 }],
    ]
    for (const key of keys) client.setQueryData(key, customer)
    client.setQueryData(['products'], { content: [] })
    await mountHook(useUpdateCustomer).mutateAsync({ id: 7, request })
    for (const key of keys) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    expect(client.getQueryState(['products'])?.isInvalidated).toBe(false)
  })
})
