import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import ManagePermissionsDialog from './ManagePermissionsDialog.vue'

const server = setupServer()
const permissions = [1, 2, 3].map(id => ({ id, resource: `RESOURCE_${id}`, action: 'READ' }))
const role = { id: 12, role_name: 'ADMIN', permissions: permissions.slice(0, 2) }
const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'permissions-dialog', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
const page = (content: unknown[]) => ({ content, page: 0, size: 1000, totalElements: content.length, totalPages: 1 })

async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token)
  const view = render(ManagePermissionsDialog, { props: { role, modelValue: false }, global: { plugins: [
    pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }], createVuetify({ components }),
  ] } })
  await view.rerender({ modelValue: true })
  await screen.findByLabelText('RESOURCE_1:READ')
  return view
}

describe('ManagePermissionsDialog', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
    server.use(
      http.get('*/api/v1/permissions', ({ request }) => {
        expect(new URL(request.url).searchParams.get('size')).toBe('1000')
        return HttpResponse.json({ success: true, data: page(permissions) })
      }),
      http.get('*/api/v1/roles', () => HttpResponse.json({ success: true, data: page([role]) })),
    )
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('disables save for an empty diff and sends only changed IDs', async () => {
    let body: unknown
    server.use(http.patch('*/api/v1/roles/12/permissions', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ success: true, data: role })
    }))
    const view = await setup()
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
    expect((screen.getByLabelText('RESOURCE_1:READ') as HTMLInputElement).checked).toBe(true)
    expect(save.disabled).toBe(true)
    await fireEvent.click(screen.getByLabelText('RESOURCE_1:READ'))
    await fireEvent.click(screen.getByLabelText('RESOURCE_3:READ'))
    expect(save.disabled).toBe(false)
    await fireEvent.click(save)
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(body).toEqual({ add: [3], remove: [1] })
  })

  it('retains the selection and remains open after a 400 response', async () => {
    server.use(http.patch('*/api/v1/roles/12/permissions', () => HttpResponse.json({ detail: 'Invalid assignment' }, { status: 400 })))
    const view = await setup()
    await fireEvent.click(screen.getByLabelText('RESOURCE_3:READ'))
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Invalid assignment')
    expect((screen.getByLabelText('RESOURCE_3:READ') as HTMLInputElement).checked).toBe(true)
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('initializes the assignment snapshot when mounted open', async () => {
    let body: unknown
    server.use(http.patch('*/api/v1/roles/12/permissions', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ success: true, data: role })
    }))
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().setToken(token)
    render(ManagePermissionsDialog, { props: { role, modelValue: true }, global: { plugins: [
      pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }], createVuetify({ components }),
    ] } })
    await screen.findByLabelText('RESOURCE_1:READ')
    expect((screen.getByLabelText('RESOURCE_1:READ') as HTMLInputElement).checked).toBe(true)
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    await fireEvent.click(screen.getByLabelText('RESOURCE_1:READ'))
    await fireEvent.click(save)
    await waitFor(() => expect(body).toEqual({ add: [], remove: [1] }))
  })

  it('keeps unsaved selections when the same role is refreshed', async () => {
    const view = await setup()
    await fireEvent.click(screen.getByLabelText('RESOURCE_3:READ'))
    await view.rerender({ role: { ...role, permissions: [] } })
    expect((screen.getByLabelText('RESOURCE_3:READ') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('RESOURCE_1:READ') as HTMLInputElement).checked).toBe(true)
  })

  it('uses the refreshed role instead of stale row permissions', async () => {
    server.use(http.get('*/api/v1/roles', () => HttpResponse.json({
      success: true, data: page([{ ...role, permissions: [permissions[2]] }]),
    })))
    await setup()
    expect((screen.getByLabelText('RESOURCE_1:READ') as HTMLInputElement).checked).toBe(false)
    expect((screen.getByLabelText('RESOURCE_3:READ') as HTMLInputElement).checked).toBe(true)
    expect(screen.getByRole('dialog', { name: /Manage Permissions — ADMIN/ })).toBeTruthy()
  })

  it('does not close a reopened dialog when an older save succeeds', async () => {
    let release: (() => void) | undefined
    let started: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    const sent = new Promise<void>(resolve => { started = resolve })
    server.use(http.patch('*/api/v1/roles/12/permissions', async () => {
      started?.()
      await pending
      return HttpResponse.json({ success: true, data: role })
    }))
    const view = await setup()
    await fireEvent.click(screen.getByLabelText('RESOURCE_3:READ'))
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await sent
    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })
    await screen.findByLabelText('RESOURCE_1:READ')
    const save = screen.getByRole('button', { name: 'Save' })
    release?.()
    await waitFor(() => expect(save.classList.contains('v-btn--loading')).toBe(false))
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByRole('dialog', { name: /Manage Permissions/ })).toBeTruthy()
  })

  it('closes the editor when a fresh complete role list no longer contains the role', async () => {
    server.use(http.get('*/api/v1/roles', () => HttpResponse.json({ success: true, data: page([]) })))
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().setToken(token)
    const view = render(ManagePermissionsDialog, { props: { role, modelValue: true }, global: { plugins: [
      pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }], createVuetify({ components }),
    ] } })
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
  })
})
