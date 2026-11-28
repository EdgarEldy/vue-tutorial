import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import CategoryFormDialog from './CategoryFormDialog.vue'

const server = setupServer()
const category = { id: 12, category_name: 'Books', created_at: '', updated_at: '', products: [] }
const token = (roles: string[]) => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'category-form', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
async function setup(existing: typeof category | null = null, roles = ['ADMIN']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(roles))
  const view = render(CategoryFormDialog, { props: { category: existing, modelValue: true }, global: { plugins: [
    pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }], createVuetify({ components }),
  ] } })
  await screen.findByText(existing ? 'Edit Category' : 'New Category')
  return view
}

describe('CategoryFormDialog', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
    server.use(http.get('*/api/v1/categories/12', () => HttpResponse.json({ data: category })))
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it.each(['', ' ', 'x'])('blocks invalid name %j without a request', async (value) => {
    let calls = 0
    server.use(http.post('*/api/v1/categories', () => { calls++; return HttpResponse.json({ data: category }) }))
    await setup()
    await fireEvent.update(screen.getByLabelText('Name'), value)
    await fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await screen.findByText('Enter at least 2 characters')
    expect(calls).toBe(0)
  })

  it('creates a trimmed name and closes only after the request resolves', async () => {
    let body: unknown
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(http.post('*/api/v1/categories', async ({ request }) => {
      body = await request.json()
      await pending
      return HttpResponse.json({ data: category })
    }))
    const view = await setup()
    await fireEvent.update(screen.getByLabelText('Name'), ' Books ')
    await fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(body).toEqual({ category_name: 'Books' }))
    expect(screen.getByRole('button', { name: 'Create' }).classList.contains('v-btn--loading')).toBe(true)
    expect((screen.getByLabelText('Name') as HTMLInputElement).disabled).toBe(true)
    expect(view.emitted('update:modelValue')).toBeUndefined()
    release?.()
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
  })

  it('prefills edit mode and submits the category ID and updated name', async () => {
    let body: unknown
    server.use(http.put('*/api/v1/categories/12', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ data: category })
    }))
    const view = await setup(category)
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Books')
    await fireEvent.update(screen.getByLabelText('Name'), 'New books')
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(body).toEqual({ category_name: 'New books' })
  })

  it('shows 400 field errors without closing the dialog', async () => {
    server.use(http.put('*/api/v1/categories/12', () => HttpResponse.json({ detail: 'Invalid', fieldErrors: { category_name: 'Name invalid' } }, { status: 400 })))
    const view = await setup(category)
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Name invalid')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('shows the 422 backend message without closing', async () => {
    server.use(http.post('*/api/v1/categories', () => HttpResponse.json({ detail: 'Name already used' }, { status: 422 })))
    const view = await setup()
    await fireEvent.update(screen.getByLabelText('Name'), 'Books')
    await fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await screen.findByText('Name already used')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('disables the draft during conflict reload and restores the latest name', async () => {
    let gets = 0
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(
      http.get('*/api/v1/categories/12', async () => {
        gets++
        if (gets > 1) {
          await pending
          return HttpResponse.json({ data: { ...category, category_name: 'Updated books' } })
        }
        return HttpResponse.json({ data: category })
      }),
      http.put('*/api/v1/categories/12', () => HttpResponse.json({ detail: 'Changed elsewhere' }, { status: 409 })),
    )
    await setup(category)
    await waitFor(() => expect(gets).toBe(1))
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Changed elsewhere')
    await fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(gets).toBe(2))
    expect((screen.getByLabelText('Name') as HTMLInputElement).disabled).toBe(true)
    release?.()
    await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Updated books'))
    expect((screen.getByLabelText('Name') as HTMLInputElement).disabled).toBe(false)
  })

  it('closes and notifies the parent when an edited category is missing', async () => {
    server.use(http.put('*/api/v1/categories/12', () => HttpResponse.json({ detail: 'Missing' }, { status: 404 })))
    const view = await setup(category)
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(view.emitted('not-found')).toHaveLength(1))
    expect(view.emitted('update:modelValue')).toContainEqual([false])
  })

  it('closes and notifies the parent when a conflict reload returns 404', async () => {
    let gets = 0
    server.use(
      http.get('*/api/v1/categories/12', () => ++gets === 1
        ? HttpResponse.json({ data: category })
        : HttpResponse.json({ detail: 'Missing' }, { status: 404 })),
      http.put('*/api/v1/categories/12', () => HttpResponse.json({ detail: 'Changed elsewhere' }, { status: 409 })),
    )
    const view = await setup(category)
    await waitFor(() => expect(gets).toBe(1))
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Changed elsewhere')
    await fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(view.emitted('not-found')).toHaveLength(1))
    expect(view.emitted('update:modelValue')).toContainEqual([false])
  })

  it('does not expose the submit action to a non-admin', async () => {
    await setup(null, [])
    expect(screen.queryByRole('button', { name: 'Create' })).toBeNull()
  })
})
