import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { router } from '@/router'
import { useAuthStore } from '@/stores/auth'
import { authRoutes, profileRoute } from './auth.routes'

const token = () => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'restored', roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

describe('auth routes', () => {
  beforeEach(() => {
    vi.stubEnv('DEV', false)
    localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => vi.unstubAllEnvs())

  it('declares public auth pages and a protected profile', () => {
    expect(authRoutes.map((route) => route.path)).toEqual([
      '/login', '/register', '/activate-account', '/forgot-password', '/reset-password',
    ])
    expect(authRoutes.every((route) => !route.meta?.requiresAuth)).toBe(true)
    expect(profileRoute.meta?.requiresAuth).toBe(true)
  })

  it('redirects an anonymous profile request with its full return URL', async () => {
    await router.push('/profile?tab=details')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.returnUrl).toBe('/profile?tab=details')
  })

  it('restores a valid stored session before authorizing the profile route', async () => {
    const stored = token()
    localStorage.setItem('vue-tutorial-token', stored)
    await router.push('/profile')
    expect(router.currentRoute.value.path).toBe('/profile')
    expect(useAuthStore().token).toBe(stored)
  })
})
