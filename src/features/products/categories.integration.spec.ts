import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { waitFor } from '@testing-library/vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createVuetify } from 'vuetify'
import { VSelect } from 'vuetify/components'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { useAuthStore } from '@/stores/auth'
import ProductsView from './views/ProductsView.vue'
import ProductFormDialog from './dialogs/ProductFormDialog.vue'

const server = setupServer()
const envelope = (data: unknown) => ({ success: true, message: 'OK', data, timestamp: '2026-01-01T00:00:00Z' })
const categories = Array.from({ length: 1001 }, (_, index) => ({ id: index + 1, category_name: `Category ${index + 1}` }))
let client: QueryClient
let mounted: VueWrapper | undefined

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
  const token = `x.${btoa(JSON.stringify({ sub: 'admin', jti: '1', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
  expect(useAuthStore().setToken(token)).toBe(true)
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
})
afterEach(() => { mounted?.unmount(); mounted = undefined; client.clear(); server.resetHandlers(); vi.unstubAllGlobals() })

async function show(target: 'list' | 'dialog') {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/products', name: 'products', component: ProductsView },
    { path: '/products/:id', name: 'product-detail', component: ProductsView },
  ] })
  await router.push('/products')
  await router.isReady()
  const global = {
    plugins: [createVuetify({ components, directives }), [VueQueryPlugin, { queryClient: client }] as [typeof VueQueryPlugin, { queryClient: QueryClient }], router],
    stubs: { ProductFormDialog: true },
  }
  mounted = target === 'list'
    ? mount(ProductsView, { global, attachTo: document.body })
    : mount(ProductFormDialog, { props: { modelValue: true, product: null }, global, attachTo: document.body })
  return mounted
}

describe.each(['list', 'dialog'] as const)('product %s category selection', (target) => {
  it.fails('loads categories beyond the first 1000 into the selector', async () => {
    const pages: number[] = []
    server.use(
      http.get('*/api/v1/categories', ({ request }) => {
        const url = new URL(request.url)
        const page = Number(url.searchParams.get('page'))
        const size = Number(url.searchParams.get('size'))
        pages.push(page)
        return HttpResponse.json(envelope({
          content: categories.slice(page * size, (page + 1) * size), page, size,
          totalElements: categories.length, totalPages: Math.ceil(categories.length / size),
        }))
      }),
      http.get('*/api/v1/products', () => HttpResponse.json(envelope({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }))),
    )
    const wrapper = await show(target)
    await waitFor(() => expect(pages).toContain(1), { timeout: 1000, onTimeout: (error) => error })
    const select = wrapper.findAllComponents(VSelect).find((element) => element.props('label') === 'Category')
    if (!select) throw new Error('Category selector was not rendered')
    await waitFor(() => expect(select.props('items')).toEqual(expect.arrayContaining([categories[1000]])))
  })

  it.fails('reports an error if a subsequent category page fails', async () => {
    const pages: number[] = []
    server.use(
      http.get('*/api/v1/categories', ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page'))
        pages.push(page)
        return page === 0
          ? HttpResponse.json(envelope({ content: categories.slice(0, 1000), page: 0, size: 1000, totalElements: 1001, totalPages: 2 }))
          : HttpResponse.json({ detail: 'Unavailable' }, { status: 500 })
      }),
      http.get('*/api/v1/products', () => HttpResponse.json(envelope({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }))),
    )
    await show(target)
    await waitFor(() => expect(pages).toContain(1), { timeout: 1000, onTimeout: (error) => error })
    await waitFor(() => expect(document.body.textContent).toContain('Unable to load categories'))
  })
})
