import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent, nextTick, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import * as cart from '../cart.service'
import { useCart } from './useCart'

vi.mock('../cart.service', () => ({ getCart: vi.fn() }))
const token = (jti: string) => `x.${btoa(JSON.stringify({ sub: jti, jti, roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const data = { id: 1, items: [], total: 17 }
let client: QueryClient
beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(() => { cleanup(); client.clear(); useAuthStore().clearToken() })
function mountHook(active = ref(true)) {
  let result!: ReturnType<typeof useCart>
  render(defineComponent({ setup() { result = useCart(active); return () => null } }), { global: { plugins: [[VueQueryPlugin, { queryClient: client }]] } })
  return result
}

describe('session cart query', () => {
  it('waits for authentication and activation, exposes loading and data, and refetches', async () => {
    let resolve!: (value: typeof data) => void
    vi.mocked(cart.getCart).mockReturnValueOnce(new Promise((done) => { resolve = done })).mockResolvedValue(data)
    const active = ref(false)
    const query = mountHook(active)
    useAuthStore().setToken(token('one'))
    await nextTick()
    expect(cart.getCart).not.toHaveBeenCalled()
    active.value = true
    await waitFor(() => expect(cart.getCart).toHaveBeenCalledTimes(1))
    expect(query.isLoading.value).toBe(true)
    resolve(data)
    await waitFor(() => expect(query.data.value).toEqual(data))
    expect(query.isLoading.value).toBe(false)
    await query.refetch()
    expect(cart.getCart).toHaveBeenCalledTimes(2)
  })

  it('exposes failures', async () => {
    useAuthStore().setToken(token('one'))
    vi.mocked(cart.getCart).mockRejectedValue(new Error('offline'))
    const query = mountHook()
    await waitFor(() => expect(query.isError.value).toBe(true))
    expect(query.data.value).toBeUndefined()
  })

  it('does not expose the old cart during session replacement or logout', async () => {
    useAuthStore().setToken(token('one'))
    vi.mocked(cart.getCart).mockResolvedValueOnce(data).mockReturnValueOnce(new Promise(() => {}))
    const query = mountHook()
    await waitFor(() => expect(query.data.value).toEqual(data))
    useAuthStore().setToken(token('two'))
    await waitFor(() => expect(cart.getCart).toHaveBeenCalledTimes(2))
    expect(query.data.value).toBeUndefined()
    useAuthStore().clearToken()
    await waitFor(() => expect(query.data.value).toBeUndefined())
  })
})
