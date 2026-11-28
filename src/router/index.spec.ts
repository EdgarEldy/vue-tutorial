import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { router } from './index'

function createToken(roles: string[]): string {
  const payload = btoa(JSON.stringify({
    sub: 'alex',
    jti: 'session',
    roles,
    permissions: [],
    exp: Math.floor(Date.now() / 1000) + 3600,
  })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  return `header.${payload}.signature`
}

describe('catalog and protected routes', () => {
  beforeEach(() => {
    vi.stubEnv('DEV', false)
    window.localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.each(['/categories', '/products'])('allows anonymous access to %s', async (path) => {
    await router.push(path)

    expect(router.currentRoute.value.path).toBe(path)
  })

  it('resolves a public product detail inside the shell and preserves its parameters', async () => {
    await router.push('/products/42?from=search')

    expect(router.currentRoute.value.name).toBe('product-detail')
    expect(router.currentRoute.value.params.id).toBe('42')
    expect(router.currentRoute.value.query.from).toBe('search')
    expect(router.currentRoute.value.meta.requiresAuth).toBe(false)
    expect(router.currentRoute.value.matched).toHaveLength(2)
  })

  it.each(['/customers?search=alice', '/orders', '/admin/users'])(
    'redirects anonymous users from %s while preserving the destination',
    async (path) => {
      await router.push(path)

      expect(router.currentRoute.value.path).toBe('/login')
      expect(router.currentRoute.value.query.returnUrl).toBe(path)
    },
  )

  it.each(['/customers', '/orders'])('allows an authenticated user to visit %s', async (path) => {
    useAuthStore().setToken(createToken([]))

    await router.push(path)

    expect(router.currentRoute.value.path).toBe(path)
  })

  it.each(['/admin/users', '/admin/roles', '/admin/permissions'])(
    'enforces the ADMIN role on %s',
    async (path) => {
      const store = useAuthStore()
      store.setToken(createToken(['CUSTOMER']))

      await router.push(path)
      expect(router.currentRoute.value.name).toBe('not-found')

      store.setToken(createToken(['ADMIN']))
      await router.push(path)
      expect(router.currentRoute.value.path).toBe(path)
    },
  )
})
