import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { router } from '@/router'
import { productRoutes } from './products.routes'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
})

describe('product routes', () => {
  it('defines lazy public list and detail routes', () => {
    expect(productRoutes.map((route) => route.name)).toEqual(['products', 'product-detail'])
    for (const route of productRoutes) {
      expect(route.meta?.requiresAuth).toBe(false)
      expect(typeof route.component).toBe('function')
    }
  })

  it.each(['/products', '/products/7'])('permits anonymous navigation to %s through the registered router', async (path) => {
    await router.push(path)
    expect(router.currentRoute.value.path).toBe(path)
    expect(router.currentRoute.value.meta.requiresAuth).toBe(false)
  })
})
