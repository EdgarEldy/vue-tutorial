import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { router } from './index'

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

  it('still redirects anonymous users from protected routes', async () => {
    await router.push('/customers?search=alice')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.returnUrl).toBe('/customers?search=alice')
  })
})
