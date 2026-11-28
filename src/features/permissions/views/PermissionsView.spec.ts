import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import PermissionsView from './PermissionsView.vue'

const server = setupServer()
const permission = { id: 12, resource: 'PRODUCT', action: 'READ' }
const page = (content: typeof permission[]) => ({ content, page: 0, size: 10, totalElements: content.length, totalPages: 1 })
const token = (roles: string[]) => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'permissions-view', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
function setup(roles: string[] = ['ADMIN']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(roles))
  return render(PermissionsView, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }], createVuetify({ components })] } })
}

describe('PermissionsView', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('displays loading followed by an empty state', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(http.get('*/api/v1/permissions', async () => { await pending; return HttpResponse.json({ success: true, data: page([]) }) }))
    const view = setup()
    expect(view.container.querySelector('.v-data-table-progress')).toBeTruthy()
    release?.()
    await view.findByText('No permissions found.')
  })

  it('shows an error and retries the list', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/permissions', ({ request }) => {
      // The form's full-list query is independent of the paginated table request.
      if (new URL(request.url).searchParams.get('size') !== '10') {
        return HttpResponse.json({ success: true, data: page([permission]) })
      }
      calls++
      return calls === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json({ success: true, data: page([permission]) })
    }))
    const view = setup()
    await view.findByText('Unable to load permissions.')
    expect(view.queryByText('No permissions found.')).toBeNull()
    await fireEvent.click(view.getByRole('button', { name: /retry/i }))
    await view.findByText('PRODUCT:READ')
  })

  it('keeps the row and dialog visible when deletion is rejected with 422', async () => {
    server.use(
      http.get('*/api/v1/permissions', () => HttpResponse.json({ success: true, data: page([permission]) })),
      http.delete('*/api/v1/permissions/12', () => HttpResponse.json({ detail: 'Permission still assigned' }, { status: 422 })),
    )
    const view = setup()
    await view.findByText('PRODUCT:READ')
    await fireEvent.click(view.getByRole('button', { name: 'Permission actions' }))
    await fireEvent.click(await screen.findByText('Delete'))
    const dialog = await screen.findByRole('dialog')
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await within(dialog).findByText('Permission still assigned')
    expect(view.getByText('PRODUCT:READ')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('requests the next server page from the table paginator', async () => {
    const pages: string[] = []
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(http.get('*/api/v1/permissions', async ({ request }) => {
      const url = new URL(request.url)
      const current = url.searchParams.get('page') ?? ''
      if (url.searchParams.get('size') === '10') {
        pages.push(current)
        if (current === '1') await pending
      }
      const row = current === '1' ? { ...permission, id: 13, resource: 'ORDER' } : permission
      return HttpResponse.json({ success: true, data: { ...page([row]), page: Number(current), totalElements: 21, totalPages: 3 } })
    }))
    const view = setup()
    await view.findByText('PRODUCT:READ')
    await fireEvent.click(view.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(pages).toContain('1'))
    expect(view.getByText('21 permissions total')).toBeTruthy()
    release?.()
    await view.findByText('ORDER:READ')
    expect(view.queryByText('PRODUCT:READ')).toBeNull()
    expect(view.container.textContent).toMatch(/11\s*[-–]\s*20\s+of\s+21/)
  })

  it('hides admin actions for a non-admin session', async () => {
    const view = setup([])
    await waitFor(() => expect(view.queryByRole('button', { name: 'New Permission' })).toBeNull())
    expect(view.queryByRole('button', { name: 'Permission actions' })).toBeNull()
  })
})
