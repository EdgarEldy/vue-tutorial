import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { router } from '@/router'
import CategoryDetailView from './CategoryDetailView.vue'

const server = setupServer()
const product = { id: 8, product_name: 'Novel', description: 'A book', unit_price: 12, active: true, category_id: 12, category_name: 'Books', images: [] }
const category = { id: 12, category_name: 'Books', created_at: '2026-01-01', updated_at: '2026-01-02', products: [product] }
async function setup(path = '/categories/12') {
  const pinia = createPinia()
  setActivePinia(pinia)
  await router.push(path)
  return render(CategoryDetailView, { global: { plugins: [pinia, router,
    [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }],
    createVuetify({ components }),
  ] } })
}

describe('CategoryDetailView', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('loads public detail and renders embedded products', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(http.get('*/api/v1/categories/12', async ({ request }) => {
      expect(request.headers.get('authorization')).toBeNull()
      await pending
      return HttpResponse.json({ data: category })
    }))
    const view = await setup()
    expect(view.getByRole('status').textContent).toContain('Loading category')
    release?.()
    await view.findByText('Books')
    expect(view.getByText('Novel')).toBeTruthy()
    expect(view.getByText('A book')).toBeTruthy()
    expect(view.getByText('Active')).toBeTruthy()
    expect(view.getByRole('link', { name: /categories/i }).getAttribute('href')).toBe('/categories')
  })

  it('shows an empty products state', async () => {
    server.use(http.get('*/api/v1/categories/12', () => HttpResponse.json({ data: { ...category, products: [] } })))
    const view = await setup()
    await view.findByText('No products found')
  })

  it('shows not found for a 404', async () => {
    server.use(http.get('*/api/v1/categories/12', () => HttpResponse.json({ detail: 'Missing' }, { status: 404 })))
    const view = await setup()
    await view.findByText('Category not found')
    expect(view.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it.each(['abc', '0', '-1', '01', '9007199254740992'])('rejects invalid ID %s without a request', async (id) => {
    let calls = 0
    server.use(http.get('*/api/v1/categories/:id', () => { calls++; return HttpResponse.json({ data: category }) }))
    const view = await setup(`/categories/${id}`)
    await view.findByText('Category not found')
    expect(calls).toBe(0)
  })

  it('allows retry after a server error', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/categories/12', () => ++calls === 1
      ? HttpResponse.json({}, { status: 500 })
      : HttpResponse.json({ data: category })))
    const view = await setup()
    await view.findByText('Unable to load the category.')
    await fireEvent.click(view.getByRole('button', { name: 'Retry' }))
    await view.findByText('Novel')
    expect(calls).toBe(2)
  })

  it('reloads detail when the real route reuses the view with another ID', async () => {
    const calls: string[] = []
    server.use(http.get('*/api/v1/categories/:id', ({ params }) => {
      const id = String(params.id)
      calls.push(id)
      return HttpResponse.json({ data: id === '12' ? category : { ...category, id: 13, category_name: 'Music', products: [] } })
    }))
    const view = await setup()
    await view.findByText('Books')
    await router.push('/categories/13')
    await view.findByText('Music')
    expect(view.queryByText('Books')).toBeNull()
    expect(calls).toEqual(['12', '13'])
  })
})
