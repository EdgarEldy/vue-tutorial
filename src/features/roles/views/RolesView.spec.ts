import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import RolesView from './RolesView.vue'

const server = setupServer()
const role = { id: 12, role_name: 'OPERATORS', permissions: [] }
const page = (content: typeof role[]) => ({ content, page: 0, size: 10, totalElements: content.length, totalPages: 1 })
const token = (roles: string[]) => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'roles-view', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
function setup(roles: string[] = ['ADMIN']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(roles))
  return render(RolesView, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }], createVuetify({ components })] } })
}

describe('RolesView', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
    server.use(http.get('*/api/v1/permissions', () => HttpResponse.json({ success: true, data: page([]) })))
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('displays loading followed by an empty state', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(http.get('*/api/v1/roles', async () => { await pending; return HttpResponse.json({ success: true, data: page([]) }) }))
    const view = setup()
    expect(view.container.querySelector('.v-data-table-progress')).toBeTruthy()
    release?.()
    await view.findByText('No roles found.')
  })

  it('shows an error and retries the list', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/roles', ({ request }) => {
      // Closed dialogs also query the full role list; isolate failures to the table page.
      if (new URL(request.url).searchParams.get('size') !== '10') {
        return HttpResponse.json({ success: true, data: page([role]) })
      }
      calls++
      return calls === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json({ success: true, data: page([role]) })
    }))
    const view = setup()
    await view.findByText('Unable to load roles.')
    expect(view.queryByText('No roles found.')).toBeNull()
    await fireEvent.click(view.getByRole('button', { name: /retry/i }))
    await view.findByText('OPERATORS')
  })

  it('keeps the row and dialog visible when deletion is rejected with 422', async () => {
    server.use(
      http.get('*/api/v1/roles', () => HttpResponse.json({ success: true, data: page([role]) })),
      http.delete('*/api/v1/roles/12', () => HttpResponse.json({ detail: 'Role still assigned' }, { status: 422 })),
    )
    const view = setup()
    await view.findByText('OPERATORS')
    await fireEvent.click(view.getByRole('button', { name: 'Role actions' }))
    await fireEvent.click(await screen.findByText('Delete'))
    const dialog = await screen.findByRole('dialog')
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await within(dialog).findByText('Role still assigned')
    expect(view.getByText('OPERATORS')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('requests the next server page from the table paginator', async () => {
    const pages: string[] = []
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(http.get('*/api/v1/roles', async ({ request }) => {
      const url = new URL(request.url)
      const current = url.searchParams.get('page') ?? ''
      if (url.searchParams.get('size') === '10') {
        pages.push(current)
        if (current === '1') await pending
      }
      const row = current === '1' ? { ...role, id: 13, role_name: 'EDITORS' } : role
      return HttpResponse.json({ success: true, data: { ...page([row]), page: Number(current), totalElements: 21, totalPages: 3 } })
    }))
    const view = setup()
    await view.findByText('OPERATORS')
    await fireEvent.click(view.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(pages).toContain('1'))
    expect(view.getByText('21 roles total')).toBeTruthy()
    release?.()
    await view.findByText('EDITORS')
    expect(view.queryByText('OPERATORS')).toBeNull()
    expect(view.container.textContent).toMatch(/11\s*[-–]\s*20\s+of\s+21/)
  })

  it('hides admin actions for a non-admin session', async () => {
    const view = setup([])
    await waitFor(() => expect(view.queryByRole('button', { name: 'New Role' })).toBeNull())
    expect(view.queryByRole('button', { name: 'Role actions' })).toBeNull()
  })
})
