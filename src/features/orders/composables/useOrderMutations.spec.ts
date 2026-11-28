import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent } from 'vue'
import { useAuthStore } from '@/stores/auth'
import * as service from '../service'
import * as cart from '../cart.service'
import type { OrderResponse } from '../types'
import { useCartMutations, useCheckout, useDeleteOrder, useUpdateOrder, useUpdateOrderStatus } from './useOrderMutations'

vi.mock('../service', () => ({ checkout: vi.fn(), updateOrder: vi.fn(), updateStatus: vi.fn(), deleteOrder: vi.fn() }))
vi.mock('../cart.service', () => ({ addItem: vi.fn(), updateItem: vi.fn(), removeItem: vi.fn(), clearCart: vi.fn() }))
const token = (jti: string) => `x.${btoa(JSON.stringify({ sub: jti, jti, roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const order: OrderResponse = { id: 7, order_number: 'ORD-7', status: 'PENDING', customer: { id: 2, first_name: 'Ada', last_name: 'Lovelace', telephone: '123', email: 'a@example.test', address: 'London' }, product: { id: 3, product_name: 'Book', unit_price: 10, description: '', category_id: 1, category_name: 'Books', active: true, images: [] }, quantity: 1, total_amount: 17, items: [] }
const basket = { id: 1, items: [], total: 0 }
let client: QueryClient
beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
  useAuthStore().setToken(token('one'))
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
})
afterEach(() => { cleanup(); client.clear(); useAuthStore().clearToken() })
function mountHook<T>(hook: () => T): T {
  let result!: T
  render(defineComponent({ setup() { result = hook(); return () => null } }), { global: { plugins: [[VueQueryPlugin, { queryClient: client }]] } })
  return result
}
function seed() {
  for (const key of [['orders', 'one', 'list'], ['customers', 'one', 'detail', 2], ['cart', 'one'], ['orders', 'two', 'list'], ['products']]) client.setQueryData(key, 'cached')
}

describe('order and cart mutations', () => {
  it('checks out and invalidates only the originating order, customer and cart caches', async () => {
    seed()
    vi.mocked(service.checkout).mockResolvedValue(order)
    await expect(mountHook(useCheckout).mutateAsync('one')).resolves.toEqual(order)
    expect(service.checkout).toHaveBeenCalledOnce()
    for (const key of [['orders', 'one', 'list'], ['customers', 'one', 'detail', 2], ['cart', 'one']]) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    expect(client.getQueryState(['orders', 'two', 'list'])?.isInvalidated).toBe(false)
    expect(client.getQueryState(['products'])?.isInvalidated).toBe(false)
  })

  it('updates, changes status and deletes with the correct arguments, without invalidating the cart', async () => {
    seed()
    vi.mocked(service.updateOrder).mockResolvedValue(order)
    vi.mocked(service.updateStatus).mockResolvedValue(order)
    vi.mocked(service.deleteOrder).mockResolvedValue()
    const request = { customer_id: 2, product_id: 3, quantity: 4 }
    await mountHook(useUpdateOrder).mutateAsync({ id: 7, request, sessionId: 'one' })
    await mountHook(useUpdateOrderStatus).mutateAsync({ id: 7, request: { status: 'CONFIRMED' }, sessionId: 'one' })
    await mountHook(useDeleteOrder).mutateAsync({ id: 7, sessionId: 'one' })
    expect(service.updateOrder).toHaveBeenCalledWith(7, request)
    expect(service.updateStatus).toHaveBeenCalledWith(7, { status: 'CONFIRMED' })
    expect(service.deleteOrder).toHaveBeenCalledWith(7)
    expect(client.getQueryState(['orders', 'one', 'list'])?.isInvalidated).toBe(true)
    expect(client.getQueryState(['customers', 'one', 'detail', 2])?.isInvalidated).toBe(true)
    expect(client.getQueryState(['cart', 'one'])?.isInvalidated).toBe(false)
  })

  it('runs all cart operations and invalidates only the current cart', async () => {
    seed()
    vi.mocked(cart.addItem).mockResolvedValue(basket)
    vi.mocked(cart.updateItem).mockResolvedValue(basket)
    vi.mocked(cart.removeItem).mockResolvedValue(basket)
    vi.mocked(cart.clearCart).mockResolvedValue(basket)
    const hooks = mountHook(useCartMutations)
    await hooks.add.mutateAsync({ request: { product_id: 3, quantity: 2 }, sessionId: 'one' })
    await hooks.update.mutateAsync({ id: 9, request: { quantity: 4 }, sessionId: 'one' })
    await hooks.remove.mutateAsync({ id: 9, sessionId: 'one' })
    await hooks.clear.mutateAsync('one')
    expect(cart.addItem).toHaveBeenCalledWith({ product_id: 3, quantity: 2 })
    expect(cart.updateItem).toHaveBeenCalledWith(9, { quantity: 4 })
    expect(cart.removeItem).toHaveBeenCalledWith(9)
    expect(cart.clearCart).toHaveBeenCalledOnce()
    expect(client.getQueryState(['cart', 'one'])?.isInvalidated).toBe(true)
    expect(client.getQueryState(['orders', 'one', 'list'])?.isInvalidated).toBe(false)
  })

  it('does not invalidate on failure or dispatch work for a different session', async () => {
    seed()
    vi.mocked(service.checkout).mockRejectedValue(new Error('empty cart'))
    const checkout = mountHook(useCheckout)
    await expect(checkout.mutateAsync('one')).rejects.toThrow('empty cart')
    expect(client.getQueryState(['cart', 'one'])?.isInvalidated).toBe(false)
    await expect(checkout.mutateAsync('old')).rejects.toThrow('Session changed before request')
    expect(service.checkout).toHaveBeenCalledTimes(1)
  })

  it('does not invalidate replacement-session caches when an old request resolves late', async () => {
    seed()
    let resolve!: (value: OrderResponse) => void
    vi.mocked(service.checkout).mockReturnValue(new Promise((done) => { resolve = done }))
    const pending = mountHook(useCheckout).mutateAsync('one')
    await waitFor(() => expect(service.checkout).toHaveBeenCalledOnce())
    useAuthStore().setToken(token('two'))
    resolve(order)
    await pending
    expect(client.getQueryState(['orders', 'one', 'list'])?.isInvalidated).toBe(false)
    expect(client.getQueryState(['orders', 'two', 'list'])?.isInvalidated).toBe(false)
    expect(client.getQueryState(['cart', 'one'])?.isInvalidated).toBe(false)
  })
})
