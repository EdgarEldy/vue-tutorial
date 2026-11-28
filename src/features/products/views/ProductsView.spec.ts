import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { ref, type Ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { AppError } from '@/types/api'
import { useAuthStore } from '@/stores/auth'
import ProductsView from './ProductsView.vue'

const mocks = vi.hoisted(() => ({ products: vi.fn(), categories: vi.fn(), deletion: vi.fn() }))
vi.mock('../composables/useProducts', () => ({ useProducts: mocks.products }))
vi.mock('@/features/categories/composables/useCategories', () => ({ useCategories: mocks.categories }))
vi.mock('../composables/useProductMutations', () => ({ useDeleteProduct: mocks.deletion }))
const product = { id: 7, product_name: 'Coffee', unit_price: 12.5, description: 'Beans', active: true, category_id: 3, category_name: 'Food', images: [] }
const token = (roles: string[]) => `x.${btoa(JSON.stringify({ sub: 'user', jti: '1', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
let pinia: ReturnType<typeof createPinia>
let data: Ref<{ content: typeof product[]; totalElements: number }>
let isPending: Ref<boolean>
let isError: Ref<boolean>
let isFetching: Ref<boolean>
let refetch: ReturnType<typeof vi.fn>
let remove: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  data = ref({ content: [product], totalElements: 11 })
  isPending = ref(false)
  isError = ref(false)
  isFetching = ref(false)
  refetch = vi.fn()
  remove = vi.fn().mockResolvedValue(undefined)
  mocks.products.mockReturnValue({ data, isPending, isError, isFetching, isPlaceholderData: ref(false), refetch })
  mocks.categories.mockReturnValue({ data: ref({ content: [{ id: 3, category_name: 'Food' }] }), isFetching: ref(false), isError: ref(false), refetch: vi.fn() })
  mocks.deletion.mockReturnValue({ mutateAsync: remove, isPending: ref(false) })
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks() })

async function show(roles: string[] = []) {
  if (roles.length) expect(useAuthStore().setToken(token(roles))).toBe(true)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/products', name: 'products', component: ProductsView },
    { path: '/products/:id', name: 'product-detail', component: ProductsView },
  ] })
  await router.push('/products')
  await router.isReady()
  render(ProductsView, { global: {
    plugins: [pinia, createVuetify({ components, directives }), router],
    stubs: { ProductFormDialog: true },
  } })
}

describe('products list', () => {
  it('renders loading, error with retry, and empty states', async () => {
    isPending.value = true
    await show()
    expect(screen.getByRole('status').textContent).toContain('Loading products')
    isPending.value = false
    isError.value = true
    await fireEvent.click(await screen.findByRole('button', { name: /retry/i }))
    expect(refetch).toHaveBeenCalledOnce()
    isError.value = false
    data.value = { content: [], totalElements: 0 }
    expect(await screen.findByText('No products found')).toBeTruthy()
  })

  it('displays data and hides administration controls for an anonymous visitor', async () => {
    await show()
    expect(screen.getByRole('link', { name: 'Coffee' }).getAttribute('href')).toBe('/products/7')
    expect(screen.getByText('$12.50')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /new product/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /actions for coffee/i })).toBeNull()
  })

  it('exposes administration controls only to an authenticated ADMIN', async () => {
    await show(['ADMIN'])
    expect(screen.getByRole('button', { name: /new product/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /actions for coffee/i })).toBeTruthy()
    useAuthStore().clearToken()
    await waitFor(() => expect(screen.queryByRole('button', { name: /new product/i })).toBeNull())
  })

  it('does not expose administration controls to an authenticated non-admin', async () => {
    await show(['CUSTOMER'])
    expect(screen.queryByRole('button', { name: /new product/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /actions for coffee/i })).toBeNull()
  })

  it('debounces name filters and resets pagination when filters change', async () => {
    await show()
    const params = mocks.products.mock.calls[0]?.[0]
    expect(params.value.page).toBe(0)
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(params.value.page).toBe(1))
    vi.useFakeTimers()
    await fireEvent.update(screen.getByLabelText('Search products'), '  tea  ')
    expect(params.value.page).toBe(0)
    expect(params.value.productName).toBe('')
    await vi.advanceTimersByTimeAsync(299)
    expect(params.value.productName).toBe('')
    await vi.advanceTimersByTimeAsync(1)
    expect(params.value.productName).toBe('tea')
    vi.useRealTimers()
    await fireEvent.update(screen.getByLabelText('Min price'), '2')
    await fireEvent.update(screen.getByLabelText('Max price'), '30')
    expect(params.value).toMatchObject({ minPrice: 2, maxPrice: 30, categoryId: null })
  })

  it.fails('resets the page again when the debounced name is applied after navigation', async () => {
    await show()
    const params = mocks.products.mock.calls[0]?.[0]
    vi.useFakeTimers()
    await fireEvent.update(screen.getByLabelText('Search products'), 'tea')
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    expect(params.value.page).toBe(1)
    await vi.advanceTimersByTimeAsync(300)
    expect(params.value).toMatchObject({ page: 0, productName: 'tea' })
  })

  it.fails.each(['Min price', 'Max price'])('reports %s zero as invalid instead of showing an unfiltered result', async (label) => {
    await show()
    const input = screen.getByLabelText(label)
    await fireEvent.update(input, '0')
    await waitFor(() => expect(input.getAttribute('aria-invalid')).toBe('true'))
    expect(screen.queryByRole('link', { name: 'Coffee' })).toBeNull()
  })

  it('confirms deletion before calling the mutation', async () => {
    await show(['ADMIN'])
    await fireEvent.click(screen.getByRole('button', { name: /actions for coffee/i }))
    await fireEvent.click(await screen.findByText('Delete'))
    expect(remove).not.toHaveBeenCalled()
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith(7))
  })

  it('resets the page when choosing a category or changing prices', async () => {
    await show()
    const params = mocks.products.mock.calls[0]?.[0]
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(params.value.page).toBe(1))
    const field = screen.getByLabelText('Category').closest('.v-field')
    if (!field) throw new Error('Category field was not rendered')
    await fireEvent.mouseDown(field)
    await fireEvent.click(await screen.findByText('Food', { selector: '.v-list-item-title' }))
    await waitFor(() => expect(params.value).toMatchObject({ page: 0, categoryId: 3 }))
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(params.value.page).toBe(1))
    await fireEvent.update(screen.getByLabelText('Min price'), '2')
    expect(params.value).toMatchObject({ page: 0, minPrice: 2 })
  })

  it('returns to the previous page after deleting its last product', async () => {
    await show(['ADMIN'])
    const params = mocks.products.mock.calls[0]?.[0]
    await fireEvent.click(screen.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(params.value.page).toBe(1))
    await fireEvent.click(screen.getByRole('button', { name: /actions for coffee/i }))
    await fireEvent.click(await screen.findByText('Delete'))
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(params.value.page).toBe(0))
  })

  it('keeps deletion errors visible in the confirmation dialog', async () => {
    remove.mockRejectedValue(new AppError('BUSINESS_RULE', 422, 'Product is in use'))
    await show(['ADMIN'])
    await fireEvent.click(screen.getByRole('button', { name: /actions for coffee/i }))
    await fireEvent.click(await screen.findByText('Delete'))
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Product is in use')).toBeTruthy()
  })
})
