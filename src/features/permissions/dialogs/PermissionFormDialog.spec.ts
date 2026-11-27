import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import PermissionFormDialog from './PermissionFormDialog.vue'

const server = setupServer()
const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'permission-form', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token)
  const view = render(PermissionFormDialog, { props: { modelValue: false }, global: { plugins: [
    pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }], createVuetify({ components }),
  ] } })
  await view.rerender({ modelValue: true })
  await screen.findByText('New Permission')
  return view
}

describe('PermissionFormDialog', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
    server.use(http.get('*/api/v1/permissions', () => HttpResponse.json({ success: true, data: { content: [], page: 0, size: 1000, totalElements: 0, totalPages: 0 } })))
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('rejects empty fields', async () => {
    await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Resource is required')
    await screen.findByText('Action is required')
  })

  it('creates a permission using trimmed values', async () => {
    let body: unknown
    server.use(http.post('*/api/v1/permissions', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ success: true, data: { id: 12, resource: 'PRODUCT', action: 'READ' } })
    }))
    const view = await setup()
    await fireEvent.update(screen.getByLabelText('Resource'), ' PRODUCT ')
    await fireEvent.update(screen.getByLabelText('Action'), ' READ ')
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(body).toEqual({ resource: 'PRODUCT', action: 'READ' })
  })

  it.each([400, 422])('retains backend errors and the draft on %s', async status => {
    server.use(http.post('*/api/v1/permissions', () => HttpResponse.json({ detail: 'Rejected', fieldErrors: { resource: 'Unavailable resource' } }, { status })))
    const view = await setup()
    await fireEvent.update(screen.getByLabelText('Resource'), 'PRODUCT')
    await fireEvent.update(screen.getByLabelText('Action'), 'READ')
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Rejected')
    await screen.findByText('Unavailable resource')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })
})
