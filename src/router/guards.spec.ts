import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { authenticated, permission, role } from './guards'

const EmptyView = { template: '<div />' }
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: EmptyView },
    { path: '/private', component: EmptyView },
    { path: '/not-found', name: 'not-found', component: EmptyView },
  ],
})

function createToken(roles: string[], permissions: string[]): string {
  const encodedPayload = btoa(
    JSON.stringify({
      sub: 'alex',
      jti: 'session',
      roles,
      permissions,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')

  return `header.${encodedPayload}.signature`
}

describe('router access guards', () => {
  beforeEach(() => {
    vi.stubEnv('DEV', false)
    setActivePinia(createPinia())
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('redirects an unauthenticated route to login with its return URL', () => {
    const destination = router.resolve('/private?tab=orders')

    expect(authenticated(destination, router.resolve('/'))).toEqual({
      path: '/login',
      query: { returnUrl: '/private?tab=orders' },
    })
  })

  it('allows navigation when a valid token is present', () => {
    useAuthStore().setToken(createToken([], []))

    expect(authenticated(router.resolve('/private'), router.resolve('/'))).toBe(true)
  })

  it('rejects a route when the required role is missing', () => {
    useAuthStore().setToken(createToken(['CUSTOMER'], []))

    expect(role('ADMIN')(router.resolve('/private'), router.resolve('/'))).toEqual({
      name: 'not-found',
    })
  })

  it('allows a route when the required role is present', () => {
    useAuthStore().setToken(createToken(['ADMIN'], []))

    expect(role('ADMIN')(router.resolve('/private'), router.resolve('/'))).toBe(true)
  })

  it('rejects a route when the required permission is missing', () => {
    useAuthStore().setToken(createToken(['ADMIN'], ['PRODUCT:READ']))

    expect(permission('PRODUCT:DELETE')(router.resolve('/private'), router.resolve('/'))).toEqual({
      name: 'not-found',
    })
  })

  it('allows a route when the required permission is present', () => {
    useAuthStore().setToken(createToken([], ['PRODUCT:READ']))

    expect(permission('PRODUCT:READ')(router.resolve('/private'), router.resolve('/'))).toBe(true)
  })
})
