import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import { useSnackbar } from '@/composables/useSnackbar'
import RoleFormDialog from './RoleFormDialog.vue'

const server = setupServer()
const role = { id: 12, role_name: 'OPERATORS', permissions: [] }
const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'role-form', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
async function setup(existing: typeof role | null = null, open = false) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token)
  const view = render(RoleFormDialog, { props: { role: existing, modelValue: open }, global: { plugins: [
    pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }], createVuetify({ components }),
  ] } })
  if (!open) await view.rerender({ modelValue: true })
  await screen.findByText(existing ? 'Edit Role' : 'New Role')
  return view
}

describe('RoleFormDialog', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
    server.use(http.get('*/api/v1/roles', () => HttpResponse.json({ success: true, data: { content: [role], page: 0, size: 1000, totalElements: 1, totalPages: 1 } })))
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('rejects an empty role name', async () => {
    await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Role name is required')
  })

  it('creates a trimmed role name', async () => {
    let body: unknown
    server.use(http.post('*/api/v1/roles', async ({ request }) => { body = await request.json(); return HttpResponse.json({ success: true, data: role }) }))
    const view = await setup()
    await fireEvent.update(screen.getByLabelText('Role name'), ' OPERATORS ')
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(body).toEqual({ role_name: 'OPERATORS' })
  })

  it('prefills edit mode and preserves backend validation feedback', async () => {
    server.use(http.put('*/api/v1/roles/12', () => HttpResponse.json({ detail: 'Rejected', fieldErrors: { role_name: 'Name unavailable' } }, { status: 400 })))
    const view = await setup(role)
    expect((screen.getByLabelText('Role name') as HTMLInputElement).value).toBe('OPERATORS')
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Name unavailable')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('prefills an edit dialog mounted initially open', async () => {
    await setup(role, true)
    expect((screen.getByLabelText('Role name') as HTMLInputElement).value).toBe('OPERATORS')
  })

  it('retains a draft when the same role is refreshed', async () => {
    const view = await setup(role, true)
    await fireEvent.update(screen.getByLabelText('Role name'), 'DRAFT')
    await view.rerender({ role: { ...role, role_name: 'UPDATED' } })
    expect((screen.getByLabelText('Role name') as HTMLInputElement).value).toBe('DRAFT')
  })

  it('ignores a previous save after the editor is reopened', async () => {
    let release: (() => void) | undefined
    let started: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    const sent = new Promise<void>(resolve => { started = resolve })
    server.use(http.put('*/api/v1/roles/12', async () => {
      started?.()
      await pending
      return HttpResponse.json({ success: true, data: role })
    }))
    const view = await setup(role)
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await sent
    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })
    await fireEvent.update(screen.getByLabelText('Role name'), 'NEW DRAFT')
    const save = screen.getByRole('button', { name: 'Save' })
    release?.()
    await waitFor(() => expect(save.classList.contains('v-btn--loading')).toBe(false))
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect((screen.getByLabelText('Role name') as HTMLInputElement).value).toBe('NEW DRAFT')
    expect(screen.getByRole('dialog', { name: 'Edit Role' })).toBeTruthy()
  })

  it('closes and reports a missing role', async () => {
    server.use(http.put('*/api/v1/roles/12', () => HttpResponse.json({ detail: 'Not found' }, { status: 404 })))
    const view = await setup(role)
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(useSnackbar().message.value).toBe('Role no longer exists.')
  })
})
