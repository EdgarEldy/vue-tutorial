import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { router } from '@/router'
import { orderRoutes } from './orders.routes'

const token = `x.${btoa(JSON.stringify({ sub: 'user', jti: 'session', roles: ['CUSTOMER'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
beforeEach(() => {
  vi.stubEnv('DEV', false)
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => { useAuthStore().clearToken(); vi.unstubAllEnvs() })
describe('order routes', () => {
  it('declares lazy list and detail routes', () => {
    expect(orderRoutes.map(({ path, name }) => [path, name])).toEqual([['orders', 'orders'], ['orders/:id', 'order-detail']])
    for (const route of orderRoutes) expect(typeof route.component).toBe('function')
  })
  it.each(['/orders?page=2', '/orders/7'])('redirects anonymous visitors from %s with returnUrl', async (path) => {
    await router.push(path)
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.returnUrl).toBe(path)
  })
  it.each([['/orders', 'orders'], ['/orders/7', 'order-detail']])('allows authenticated non-admin access to %s', async (path, name) => {
    useAuthStore().setToken(token)
    await router.push(path)
    expect(router.currentRoute.value.name).toBe(name)
    expect(router.currentRoute.value.meta.requiresAuth).toBe(true)
  })
})
