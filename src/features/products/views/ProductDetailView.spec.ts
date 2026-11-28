import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ref } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { AppError } from '@/types/api'
import ProductDetailView from './ProductDetailView.vue'

const state = vi.hoisted(() => ({ useProduct: vi.fn() }))
vi.mock('../composables/useProducts', () => ({ useProduct: state.useProduct }))
const product = {
  id: 7, product_name: 'Coffee', unit_price: 12.5, description: 'Beans',
  active: true, category_id: 3, category_name: 'Food',
  images: [{ id: 1, image_url: '/coffee.png', alt_text: 'Coffee beans', is_primary: true, display_order: 0 }],
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  setActivePinia(createPinia())
  state.useProduct.mockReset()
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

async function show(path: string, result: Record<string, unknown>) {
  state.useProduct.mockReturnValue(result)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/products', name: 'products', component: ProductDetailView },
    { path: '/products/:id', name: 'product-detail', component: ProductDetailView },
  ] })
  await router.push(path)
  await router.isReady()
  render(ProductDetailView, { global: { plugins: [createVuetify({ components, directives }), router] } })
}

describe('product detail', () => {
  it('displays the loading state', async () => {
    await show('/products/7', { data: ref(undefined), error: ref(null), isPending: ref(true), isError: ref(false), refetch: vi.fn() })
    expect(screen.getByRole('status').textContent).toContain('Loading product')
  })

  it('shows a retryable error', async () => {
    const refetch = vi.fn()
    await show('/products/7', { data: ref(undefined), error: ref(new Error('offline')), isPending: ref(false), isError: ref(true), refetch })
    expect(screen.getByRole('alert').textContent).toContain('Unable to load')
    await fireEvent.click(screen.getByRole('button', { name: /retry/i }))
    expect(refetch).toHaveBeenCalledOnce()
  })

  it('renders not-found for invalid ids and 404 responses', async () => {
    const result = { data: ref(undefined), error: ref(null), isPending: ref(true), isError: ref(false), refetch: vi.fn() }
    await show('/products/abc', result)
    expect(screen.getByText('Product not found')).toBeTruthy()
    expect(state.useProduct.mock.calls[0]?.[0].value).toBeNull()
    cleanup()
    await show('/products/7', { ...result, error: ref(new AppError('NOT_FOUND', 404, 'Missing')), isError: ref(true) })
    expect(screen.getByText('Product not found')).toBeTruthy()
  })

  it('renders product details, formatted price and image metadata', async () => {
    await show('/products/7', { data: ref(product), error: ref(null), isPending: ref(false), isError: ref(false), refetch: vi.fn() })
    expect(screen.getByText('Coffee')).toBeTruthy()
    expect(screen.getByText('$12.50')).toBeTruthy()
    expect(screen.getByText('Food')).toBeTruthy()
    expect(screen.getByText('Coffee beans')).toBeTruthy()
  })

  it('shows an empty state when a product has no images', async () => {
    await show('/products/7', { data: ref({ ...product, images: [] }), error: ref(null), isPending: ref(false), isError: ref(false), refetch: vi.fn() })
    expect(screen.getByText('No images found')).toBeTruthy()
  })
})
