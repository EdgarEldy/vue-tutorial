import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { router } from '@/router'
import { useAuthStore } from '@/stores/auth'
import { categoryRoutes } from './categories.routes'

const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'routes', roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

describe('category routes', () => {
  beforeEach(() => {
    vi.stubEnv('DEV', false)
    localStorage.clear()
    sessionStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => vi.unstubAllEnvs())

  it('declares public list and detail routes', () => {
    expect(categoryRoutes.map(route => [route.path, route.name, route.meta?.requiresAuth])).toEqual([
      ['categories', 'categories', false],
      ['categories/:id', 'category-detail', false],
    ])
  })

  it.each([
    ['/categories?size=10', 'categories'],
    ['/categories/12', 'category-detail'],
  ])('allows anonymous access to the actual route %s', async (path, name) => {
    await router.push(path)
    expect(router.currentRoute.value.fullPath).toBe(path)
    expect(router.currentRoute.value.name).toBe(name)
    expect(router.currentRoute.value.meta.requiresAuth).toBe(false)
  })

  it('allows an authenticated non-admin to visit public detail', async () => {
    useAuthStore().setToken(token)
    await router.push('/categories/12')
    expect(router.currentRoute.value.name).toBe('category-detail')
  })
})
