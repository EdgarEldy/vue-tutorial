import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { AppError } from '@/types/api'
import { useAuthStore } from '@/stores/auth'
import ProductFormDialog from './ProductFormDialog.vue'

const mocks = vi.hoisted(() => ({ categories: vi.fn(), product: vi.fn(), create: vi.fn(), update: vi.fn() }))
vi.mock('@/features/categories/composables/useAllCategories', () => ({ useAllCategories: mocks.categories }))
vi.mock('../composables/useProducts', () => ({ useProduct: mocks.product }))
vi.mock('../composables/useProductMutations', () => ({ useCreateProduct: mocks.create, useUpdateProduct: mocks.update }))
const product = { id: 7, product_name: 'Coffee', unit_price: 10, description: 'Beans', active: true, category_id: 3, category_name: 'Food', images: [] }
const token = (roles: string[]) => `x.${btoa(JSON.stringify({ sub: 'user', jti: '1', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
let pinia: ReturnType<typeof createPinia>
let create: ReturnType<typeof vi.fn>
let update: ReturnType<typeof vi.fn>
let reload: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  expect(useAuthStore().setToken(token(['ADMIN']))).toBe(true)
  create = vi.fn()
  update = vi.fn()
  reload = vi.fn()
  mocks.categories.mockReturnValue({ data: ref({ content: [{ id: 3, category_name: 'Food' }] }), isPending: ref(false), isError: ref(false), refetch: vi.fn() })
  mocks.product.mockReturnValue({ refetch: reload })
  mocks.create.mockReturnValue({ mutateAsync: create, isPending: ref(false) })
  mocks.update.mockReturnValue({ mutateAsync: update, isPending: ref(false) })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks() })

function show(edit = true) {
  return render(ProductFormDialog, {
    props: { modelValue: true, product: edit ? product : null },
    global: { plugins: [pinia, createVuetify({ components, directives }), [VueQueryPlugin, { queryClient: new QueryClient() }]] },
  })
}

describe('product form dialog', () => {
  it('loads categories and pre-fills the edit draft', async () => {
    show()
    expect(mocks.categories).toHaveBeenCalled()
    expect((await screen.findByLabelText('Name') as HTMLInputElement).value).toBe('Coffee')
    expect((screen.getByLabelText('Price ($)') as HTMLInputElement).value).toBe('10')
    expect((screen.getByLabelText('Description') as HTMLTextAreaElement).value).toBe('Beans')
    expect(screen.getByText('Food')).toBeTruthy()
  })

  it('rejects empty names and nonpositive prices before sending an update', async () => {
    show()
    await fireEvent.update(await screen.findByLabelText('Name'), ' ')
    await fireEvent.update(screen.getByLabelText('Price ($)'), '0')
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Name is required')
    expect(screen.getByText('Price must be greater than zero')).toBeTruthy()
    expect(update).not.toHaveBeenCalled()
  })

  it('requires a category when creating and submits the selected category', async () => {
    create.mockResolvedValue(product)
    const view = show(false)
    await fireEvent.update(await screen.findByLabelText('Name'), 'Coffee')
    await fireEvent.update(screen.getByLabelText('Price ($)'), '12')
    await fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await screen.findByText('Category is required')
    expect(create).not.toHaveBeenCalled()
    await waitFor(() => expect((screen.getByLabelText('Category') as HTMLInputElement).disabled).toBe(false))
    const field = screen.getByLabelText('Category').closest('.v-field')
    if (!field) throw new Error('Category field was not rendered')
    await fireEvent.mouseDown(field)
    await fireEvent.click(await screen.findByText('Food'))
    await fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith({
      product_name: 'Coffee', category_id: 3, unit_price: 12, description: '',
    }))
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('submits the normalized edit payload and closes after success', async () => {
    update.mockResolvedValue(product)
    const view = show()
    await fireEvent.update(await screen.findByLabelText('Name'), ' Tea ')
    await fireEvent.update(screen.getByLabelText('Price ($)'), '15.5')
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ id: 7, request: {
      product_name: 'Tea', category_id: 3, unit_price: 15.5, description: 'Beans',
    } }))
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it.each([
    { label: 'empty', description: '' },
    { label: 'long', description: 'x'.repeat(5000) },
  ])('accepts a $label description without inventing validation rules', async ({ description }) => {
    update.mockResolvedValue(product)
    show()
    await fireEvent.update(await screen.findByLabelText('Description'), description)
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({
      id: 7, request: { product_name: 'Coffee', category_id: 3, unit_price: 10, description },
    }))
  })

  it('keeps a conflicting draft open and reloads the latest product', async () => {
    update.mockRejectedValue(new AppError('CONFLICT', 409, 'Changed elsewhere'))
    reload.mockResolvedValue({ isSuccess: true, data: { ...product, product_name: 'Latest', unit_price: 20 } })
    const view = show()
    await fireEvent.update(await screen.findByLabelText('Name'), 'Draft')
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Changed elsewhere')
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Draft')
    await fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Latest'))
    expect(screen.queryByText('Changed elsewhere')).toBeNull()
  })

  it('injects server field errors without closing the draft', async () => {
    update.mockRejectedValue(new AppError('VALIDATION', 400, 'Invalid fields', { product_name: 'Name already used' }))
    const view = show()
    await fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    await screen.findByText('Name already used')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('closes and reports a missing product or category', async () => {
    update.mockRejectedValue(new AppError('NOT_FOUND', 404, 'Missing'))
    const view = show()
    await fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(view.emitted('not-found')).toHaveLength(1))
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('keeps business-rule errors visible without closing', async () => {
    update.mockRejectedValue(new AppError('BUSINESS_RULE', 422, 'Invalid product'))
    const view = show()
    await fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    await screen.findByText('Invalid product')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('prevents a second submit and disables closing while saving', async () => {
    let resolve: (value: typeof product) => void = () => { throw new Error('Promise was not initialized') }
    update.mockReturnValue(new Promise((done) => { resolve = done }))
    show()
    await fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(update).toHaveBeenCalledOnce())
    expect((screen.getByRole('button', { name: 'Close' }) as HTMLButtonElement).disabled).toBe(true)
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(update).toHaveBeenCalledOnce()
    resolve(product)
  })

  it('reports a missing resource when reloading a conflict', async () => {
    update.mockRejectedValue(new AppError('CONFLICT', 409, 'Changed elsewhere'))
    reload.mockResolvedValue({ isSuccess: false, error: new AppError('NOT_FOUND', 404, 'Missing') })
    const view = show()
    await fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    await fireEvent.click(await screen.findByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(view.emitted('not-found')).toHaveLength(1))
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('discards the previous draft after a session change', async () => {
    show()
    await fireEvent.update(await screen.findByLabelText('Name'), 'Private draft')
    expect(useAuthStore().setToken(token(['USER']))).toBe(true)
    await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Coffee'))
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
    expect(update).not.toHaveBeenCalled()
  })

  it('does not close a newer draft when an earlier submission resolves', async () => {
    let resolve: (value: typeof product) => void = () => { throw new Error('Promise was not initialized') }
    update.mockReturnValue(new Promise((done) => { resolve = done }))
    const view = show()
    await fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(update).toHaveBeenCalledOnce())
    await view.rerender({ modelValue: false, product })
    await view.rerender({ modelValue: true, product: { ...product, id: 8, product_name: 'New draft' } })
    resolve(product)
    await flushPromises()
    await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('New draft'))
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })
})
