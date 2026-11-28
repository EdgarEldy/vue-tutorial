import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { router } from '@/router'
import { useAuthStore } from '@/stores/auth'
import CategoriesView from './CategoriesView.vue'

const server = setupServer()
const category = { id: 12, category_name: 'Books', created_at: '2026-01-01', updated_at: '', products: [] }
const page = (content: typeof category[], current = 0, total = content.length) => ({ content, page: current, size: 10, totalElements: total, totalPages: Math.ceil(total / 10) })
const token = (roles: string[]) => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'category-view', roles, permissions: ['CATEGORY:READ'], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
async function setup(roles: string[] | null = null) {
  const pinia = createPinia()
  setActivePinia(pinia)
  if (roles) useAuthStore().setToken(token(roles))
  await router.push('/categories')
  return render(CategoriesView, { global: { plugins: [pinia, router,
    [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }],
    createVuetify({ components }),
  ] } })
}

describe('CategoriesView', () => {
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

  it('displays loading and then the empty state to anonymous visitors', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(http.get('*/api/v1/categories', async () => { await pending; return HttpResponse.json({ data: page([]) }) }))
    const view = await setup()
    expect(view.getByRole('status').textContent).toContain('Loading categories')
    release?.()
    await view.findByText('No categories found')
    expect(view.queryByRole('button', { name: 'New Category' })).toBeNull()
  })

  it('shows an error and recovers via retry', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/categories', () => ++calls === 1
      ? HttpResponse.json({}, { status: 500 })
      : HttpResponse.json({ data: page([category]) })))
    const view = await setup()
    await view.findByText('Unable to load categories.')
    await fireEvent.click(view.getByRole('button', { name: 'Retry' }))
    await view.findByText('Books')
    expect(calls).toBe(2)
    expect(view.getByRole('link', { name: 'Books' }).getAttribute('href')).toBe('/categories/12')
  })

  it('hides administrative actions for a non-admin even with read permission', async () => {
    server.use(http.get('*/api/v1/categories', () => HttpResponse.json({ data: page([category]) })))
    const view = await setup(['CUSTOMER'])
    await view.findByText('Books')
    expect(view.queryByRole('button', { name: 'New Category' })).toBeNull()
    expect(view.queryByRole('button', { name: 'Actions for Books' })).toBeNull()
  })

  it('requests the next zero-based server page and replaces the displayed row', async () => {
    const pages: string[] = []
    server.use(http.get('*/api/v1/categories', ({ request }) => {
      const current = Number(new URL(request.url).searchParams.get('page'))
      pages.push(String(current))
      return HttpResponse.json({ data: page([current === 0 ? category : { ...category, id: 13, category_name: 'Music' }], current, 21) })
    }))
    const view = await setup()
    await view.findByText('Books')
    await fireEvent.click(view.getByRole('button', { name: /next page/i }))
    await view.findByText('Music')
    expect(view.queryByText('Books')).toBeNull()
    expect(pages).toEqual(['0', '1'])
  })

  it('keeps the row and shows the backend 422 message inline after delete', async () => {
    let deletes = 0
    server.use(
      http.get('*/api/v1/categories', () => HttpResponse.json({ data: page([category]) })),
      http.delete('*/api/v1/categories/12', () => { deletes++; return HttpResponse.json({ detail: 'Category has products' }, { status: 422 }) }),
    )
    const view = await setup(['ADMIN'])
    await view.findByText('Books')
    const row = view.getByRole('link', { name: 'Books' }).closest('tr')
    if (!row) throw new Error('Category row not found')
    expect(view.getByRole('button', { name: 'New Category' })).toBeTruthy()
    await fireEvent.click(view.getByRole('button', { name: 'Actions for Books' }))
    await fireEvent.click(await screen.findByText('Delete'))
    await fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete category' })
    await within(dialog).findByText('Category has products')
    expect(within(row).getByText('Category has products')).toBeTruthy()
    expect(row.isConnected).toBe(true)
    expect(deletes).toBe(1)
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(within(row).getByText('Category has products')).toBeTruthy()
    expect(row.isConnected).toBe(true)
  })

  it('reloads a conflicted deletion before allowing another confirmation', async () => {
    let gets = 0
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(
      http.get('*/api/v1/categories', async () => {
        gets++
        if (gets > 1) {
          await pending
          return HttpResponse.json({ data: page([{ ...category, category_name: 'Updated books' }]) })
        }
        return HttpResponse.json({ data: page([category]) })
      }),
      http.delete('*/api/v1/categories/12', () => HttpResponse.json({ detail: 'Changed elsewhere' }, { status: 409 })),
    )
    const view = await setup(['ADMIN'])
    await view.findByText('Books')
    await fireEvent.click(view.getByRole('button', { name: 'Actions for Books' }))
    await fireEvent.click(await screen.findByText('Delete'))
    const dialog = await screen.findByRole('dialog', { name: 'Delete category' })
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await within(dialog).findByText('Changed elsewhere')
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(gets).toBe(2))
    expect(within(dialog).getByRole('button', { name: 'Delete' }).classList.contains('v-btn--loading')).toBe(true)
    release?.()
    await within(dialog).findByText('Delete Updated books?')
    expect(within(dialog).queryByText('Changed elsewhere')).toBeNull()
  })

  it('closes a missing edit and displays the message outside the dialog', async () => {
    let gets = 0
    server.use(
      http.get('*/api/v1/categories', () => HttpResponse.json({ data: page(++gets === 1 ? [category] : []) })),
      http.put('*/api/v1/categories/12', () => HttpResponse.json({ detail: 'Missing' }, { status: 404 })),
    )
    const view = await setup(['ADMIN'])
    await view.findByText('Books')
    await fireEvent.click(view.getByRole('button', { name: 'Actions for Books' }))
    await fireEvent.click(await screen.findByText('Edit'))
    await screen.findByText('Edit Category')
    const dialog = screen.getByRole('dialog', { name: 'Edit Category' })
    const content = dialog.querySelector('.v-overlay__content')
    if (!content) throw new Error('Dialog content not found')
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    const message = await view.findByText('This category no longer exists.')
    expect(dialog.contains(message)).toBe(false)
    // Vuetify may retain the overlay in the DOM while hiding its content.
    await waitFor(() => expect(!dialog.isConnected || getComputedStyle(content).display === 'none').toBe(true))
    await waitFor(() => expect(gets).toBeGreaterThan(1))
  })

  it('lets an admin open edit from the row menu', async () => {
    server.use(
      http.get('*/api/v1/categories', () => HttpResponse.json({ data: page([category]) })),
      http.get('*/api/v1/categories/12', () => HttpResponse.json({ data: category })),
    )
    const view = await setup(['ADMIN'])
    await view.findByText('Books')
    await fireEvent.click(view.getByRole('button', { name: 'Actions for Books' }))
    await fireEvent.click(await screen.findByText('Edit'))
    await screen.findByText('Edit Category')
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Books')
  })

  it('returns to the preceding page after deleting the last row of a later page', async () => {
    let deleted = false
    const pages: number[] = []
    server.use(
      http.get('*/api/v1/categories', ({ request }) => {
        const current = Number(new URL(request.url).searchParams.get('page'))
        pages.push(current)
        const row = current === 0 ? category : { ...category, id: 13, category_name: 'Music' }
        return HttpResponse.json({ data: page(current === 1 && deleted ? [] : [row], current, deleted ? 10 : 11) })
      }),
      http.delete('*/api/v1/categories/13', () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const view = await setup(['ADMIN'])
    await view.findByText('Books')
    await fireEvent.click(view.getByRole('button', { name: /next page/i }))
    await view.findByText('Music')
    await fireEvent.click(view.getByRole('button', { name: 'Actions for Music' }))
    await fireEvent.click(await screen.findByText('Delete'))
    await fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(deleted).toBe(true))
    await view.findByText('Books')
    expect(pages).toContain(1)
    await waitFor(() => expect(pages.at(-1)).toBe(0))
  })
})
