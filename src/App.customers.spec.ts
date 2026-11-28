import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from './App.vue'
import { queryClient } from '@/plugins/query'
import { useAuthStore } from '@/stores/auth'
import * as service from '@/features/customers/service'
import { useCreateCustomer, useDeleteCustomer, useUpdateCustomer } from '@/features/customers/composables/useCustomerMutations'

vi.mock('@/features/customers/service', () => ({ create: vi.fn(), update: vi.fn(), delete: vi.fn() }))
const request = { first_name: 'Ada', last_name: 'Lovelace', telephone: '+123456789', email: 'ada@example.test', address: 'London' }
const customer = { ...request, id: 7, products: [], total: 0 }
const token = (jti: string, roles: string[] = []) => `x.${btoa(JSON.stringify({
  sub: 'alex', jti, roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600,
}))}.x`
let pinia: ReturnType<typeof createPinia>

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  queryClient.clear()
  vi.resetAllMocks()
  pinia = createPinia()
  setActivePinia(pinia)
})
afterEach(() => {
  cleanup()
  useAuthStore().clearToken()
  queryClient.clear()
  vi.restoreAllMocks()
})

async function mountApp() {
  const auth = useAuthStore()
  vi.spyOn(auth, 'verifyRestoredSession').mockResolvedValue('valid')
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
  await router.push('/')
  await router.isReady()
  let hooks!: {
    create: ReturnType<typeof useCreateCustomer>
    update: ReturnType<typeof useUpdateCustomer>
    remove: ReturnType<typeof useDeleteCustomer>
  }
  const Harness = defineComponent({
    setup() {
      hooks = { create: useCreateCustomer(), update: useUpdateCustomer(), remove: useDeleteCustomer() }
      return () => h(App)
    },
  })
  render(Harness, { global: {
    plugins: [pinia, router, [VueQueryPlugin, { queryClient }]],
    stubs: { 'v-app': { template: '<div><slot /></div>' }, 'v-main': true, 'v-snackbar': true },
  } })
  return hooks
}

describe('customer session cache cleanup in App', () => {
  it('removes old session queries and real customer mutations while retaining unrelated caches', async () => {
    const auth = useAuthStore()
    auth.setToken(token('old'))
    const hooks = await mountApp()
    const oldKeys = [
      ['customers', 'old', 'list', { page: 0, size: 10 }],
      ['customers', 'old', 'detail', 7],
      ['customers', 'old', 'orders', 7, { page: 0, size: 10 }],
    ]
    for (const key of oldKeys) queryClient.setQueryData(key, customer)
    queryClient.setQueryData(['customers', 'new', 'detail', 7], { id: 8 })
    queryClient.setQueryData(['products'], { content: [] })
    vi.mocked(service.create).mockResolvedValue(customer)
    vi.mocked(service.update).mockResolvedValue(customer)
    vi.mocked(service.delete).mockResolvedValue()
    await hooks.create.mutateAsync(request)
    await hooks.update.mutateAsync({ id: 7, request })
    await hooks.remove.mutateAsync(7)
    const cache = queryClient.getMutationCache()
    const customerMutations = cache.findAll({ mutationKey: ['customers'] })
    expect(customerMutations).toHaveLength(3)
    expect(customerMutations.every((mutation) => mutation.state.variables !== undefined)).toBe(true)
    const unrelated = cache.build(queryClient, { mutationKey: ['products'], mutationFn: async () => 'saved' })
    await unrelated.execute(undefined)

    auth.setToken(token('old', ['ADMIN']))
    expect(cache.findAll({ mutationKey: ['customers'] })).toHaveLength(3)
    expect(queryClient.getQueryData(oldKeys[0]!)).toEqual(customer)

    auth.setToken(token('new'))
    for (const key of oldKeys) expect(queryClient.getQueryState(key)).toBeUndefined()
    expect(queryClient.getQueryData(['customers', 'new', 'detail', 7])).toEqual({ id: 8 })
    expect(queryClient.getQueryData(['products'])).toEqual({ content: [] })
    expect(cache.findAll({ mutationKey: ['customers'] })).toHaveLength(0)
    expect(cache.findAll({ mutationKey: ['products'] })).toEqual([unrelated])
  })

  it('removes session data on logout and does not restore a pending mutation to the cache', async () => {
    const auth = useAuthStore()
    auth.setToken(token('old'))
    const hooks = await mountApp()
    let resolve!: (value: typeof customer) => void
    vi.mocked(service.create).mockReturnValue(new Promise((done) => { resolve = done }))
    queryClient.setQueryData(['customers', 'old', 'detail', 7], customer)
    const pending = hooks.create.mutateAsync(request)
    await waitFor(() => expect(service.create).toHaveBeenCalledOnce())
    expect(queryClient.getMutationCache().findAll({ mutationKey: ['customers'] })).toHaveLength(1)
    auth.clearToken()
    expect(queryClient.getQueryState(['customers', 'old', 'detail', 7])).toBeUndefined()
    expect(queryClient.getMutationCache().findAll({ mutationKey: ['customers'] })).toHaveLength(0)
    resolve(customer)
    await pending
    expect(queryClient.getMutationCache().findAll({ mutationKey: ['customers'] })).toHaveLength(0)
  })

  it('uses the real shared QueryClient', () => {
    expect(queryClient).toBeInstanceOf(QueryClient)
  })
})
