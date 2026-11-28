import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { router } from '@/router'
import { customerRoutes } from './customers.routes'

const token = (roles: string[]) => `x.${btoa(JSON.stringify({
  sub: 'alex', jti: 'session', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600,
}))}.x`

beforeEach(() => {
  vi.stubEnv('DEV', false)
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => vi.unstubAllEnvs())

describe('customer routes', () => {
  it('declares three lazy routes', () => {
    expect(customerRoutes.map(({ path, name }) => [path, name])).toEqual([
      ['customers', 'customers'], ['customers/:id', 'customer-detail'],
      ['customers/:id/orders', 'customer-orders'],
    ])
    for (const route of customerRoutes) expect(typeof route.component).toBe('function')
  })

  it.each(['/customers?search=alice', '/customers/7', '/customers/7/orders?page=2'])(
    'redirects anonymous navigation to %s preserving the destination',
    async (path) => {
      await router.push(path)
      expect(router.currentRoute.value.path).toBe('/login')
      expect(router.currentRoute.value.query.returnUrl).toBe(path)
    },
  )

  it.each([
    ['/customers', 'customers'],
    ['/customers/7', 'customer-detail'],
    ['/customers/7/orders', 'customer-orders'],
  ])('allows an authenticated non-admin to visit %s', async (path, name) => {
    useAuthStore().setToken(token(['CUSTOMER']))
    await router.push(path)
    expect(router.currentRoute.value.name).toBe(name)
    expect(router.currentRoute.value.meta.requiresAuth).toBe(true)
    if (path.includes('/7')) expect(router.currentRoute.value.params.id).toBe('7')
  })
})
