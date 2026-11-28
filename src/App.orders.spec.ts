import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/vue'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from './App.vue'
import { queryClient } from '@/plugins/query'
import { useAuthStore } from '@/stores/auth'
import * as service from '@/features/orders/service'
import { useCheckout } from '@/features/orders/composables/useOrderMutations'
import type { OrderResponse } from '@/features/orders/types'

vi.mock('@/features/orders/service', () => ({ checkout: vi.fn() }))
const token = (jti: string, roles: string[] = []) => `x.${btoa(JSON.stringify({ sub: 'user', jti, roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const order: OrderResponse = { id: 7, order_number: 'ORD-7', status: 'PENDING', customer: { id: 2, first_name: 'Ada', last_name: 'Lovelace', telephone: '123', email: 'a@example.test', address: 'London' }, product: { id: 3, product_name: 'Book', unit_price: 10, description: '', category_id: 1, category_name: 'Books', active: true, images: [] }, quantity: 1, total_amount: 17, items: [] }
let pinia: ReturnType<typeof createPinia>
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  queryClient.clear()
  vi.resetAllMocks()
  pinia = createPinia()
  setActivePinia(pinia)
})
afterEach(() => { cleanup(); useAuthStore().clearToken(); queryClient.clear(); vi.restoreAllMocks() })
async function mountApp() {
  vi.spyOn(useAuthStore(), 'verifyRestoredSession').mockResolvedValue('valid')
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
  await router.push('/')
  await router.isReady()
  let checkout!: ReturnType<typeof useCheckout>
  const harness = defineComponent({ setup() { checkout = useCheckout(); return () => h(App) } })
  render(harness, { global: {
    plugins: [pinia, router, [VueQueryPlugin, { queryClient }]],
    stubs: { 'v-app': { template: '<div><slot /></div>' }, 'v-main': true, 'v-snackbar': true },
  } })
  return checkout
}
describe('order session cache cleanup', () => {
  it('removes old order and cart queries and mutations but retains unrelated and replacement data', async () => {
    const auth = useAuthStore()
    auth.setToken(token('old'))
    const checkout = await mountApp()
    const oldKeys = [['orders', 'old', 'list'], ['orders', 'old', 'detail', 7], ['cart', 'old']]
    for (const key of oldKeys) queryClient.setQueryData(key, order)
    queryClient.setQueryData(['orders', 'new', 'detail', 7], 'new')
    queryClient.setQueryData(['products'], 'public')
    vi.mocked(service.checkout).mockResolvedValue(order)
    await checkout.mutateAsync('old')
    const mutations = queryClient.getMutationCache()
    expect(mutations.findAll({ mutationKey: ['orders'] })).toHaveLength(1)
    auth.setToken(token('old', ['ADMIN']))
    expect(queryClient.getQueryData(oldKeys[0]!)).toEqual(order)
    auth.setToken(token('new'))
    for (const key of oldKeys) expect(queryClient.getQueryState(key)).toBeUndefined()
    expect(mutations.findAll({ mutationKey: ['orders'] })).toHaveLength(0)
    expect(queryClient.getQueryData(['orders', 'new', 'detail', 7])).toBe('new')
    expect(queryClient.getQueryData(['products'])).toBe('public')
  })
  it('does not reinsert a pending checkout after logout', async () => {
    const auth = useAuthStore()
    auth.setToken(token('old'))
    const checkout = await mountApp()
    let resolve!: (value: OrderResponse) => void
    vi.mocked(service.checkout).mockReturnValue(new Promise((done) => { resolve = done }))
    queryClient.setQueryData(['cart', 'old'], 'private')
    const pending = checkout.mutateAsync('old')
    await waitFor(() => expect(service.checkout).toHaveBeenCalledOnce())
    auth.clearToken()
    expect(queryClient.getQueryState(['cart', 'old'])).toBeUndefined()
    expect(queryClient.getMutationCache().findAll({ mutationKey: ['orders'] })).toHaveLength(0)
    resolve(order)
    await pending
    expect(queryClient.getMutationCache().findAll({ mutationKey: ['orders'] })).toHaveLength(0)
  })
})
