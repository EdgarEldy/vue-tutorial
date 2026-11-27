import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { router } from '@/router'
import { rbacRoutes } from './rbac.routes'

const token = (roles: string[]) => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'routes', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
const paths = ['/users', '/roles', '/permissions', '/admin/users', '/admin/roles', '/admin/permissions']

describe('RBAC routes', () => {
  beforeEach(() => {
    vi.stubEnv('DEV', false)
    localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => vi.unstubAllEnvs())

  it('requires authentication and ADMIN on every administrative route', () => {
    expect(rbacRoutes).toHaveLength(3)
    expect(rbacRoutes.every(route => route.meta?.requiresAuth && route.meta.role === 'ADMIN')).toBe(true)
  })

  it.each(paths)('preserves %s for anonymous users', async path => {
    await router.push(`${path}?page=2`)
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.returnUrl).toBe(`${path}?page=2`)
  })

  it.each(paths)('allows ADMIN to visit %s', async path => {
    useAuthStore().setToken(token(['ADMIN']))
    await router.push(path)
    expect(router.currentRoute.value.path).toBe(path)
  })

  it.each(paths)('conceals %s from non-admin users via the not-found route', async path => {
    useAuthStore().setToken(token(['CUSTOMER']))
    await router.push(path)
    expect(router.currentRoute.value.name).toBe('not-found')
  })
})
