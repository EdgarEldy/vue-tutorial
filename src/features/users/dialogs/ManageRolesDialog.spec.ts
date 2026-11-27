import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import ManageRolesDialog from './ManageRolesDialog.vue'

const server = setupServer()
const roles = [1, 2, 3].map(id => ({ id, role_name: `ROLE_${id}`, permissions: [] }))
const user = { id: 12, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: roles.slice(0, 2) }
const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'roles-dialog', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

async function setup(open = false) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token)
  const view = render(ManageRolesDialog, { props: { user: { ...user, roles: [] }, modelValue: open }, global: { plugins: [
    pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }], createVuetify({ components }),
  ] } })
  if (!open) await view.rerender({ modelValue: true })
  await screen.findByLabelText('ROLE_1')
  await waitFor(() => expect((screen.getByLabelText('ROLE_1') as HTMLInputElement).checked).toBe(true))
  return view
}

describe('ManageRolesDialog', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
    server.use(
      http.get('*/api/v1/users/12', () => HttpResponse.json({ success: true, data: user })),
      http.get('*/api/v1/roles', ({ request }) => {
        expect(new URL(request.url).searchParams.get('size')).toBe('1000')
        return HttpResponse.json({ success: true, data: { content: roles, page: 0, size: 1000, totalElements: 3, totalPages: 1 } })
      }),
    )
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('initializes an open dialog from fetched user detail rather than the list row', async () => {
    await setup(true)
    expect((screen.getByLabelText('ROLE_1') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('ROLE_2') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('disables save until the detail assignment changes and sends only the diff', async () => {
    let body: unknown
    server.use(http.patch('*/api/v1/users/12/roles', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ success: true, data: user })
    }))
    const view = await setup()
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    await fireEvent.click(screen.getByLabelText('ROLE_1'))
    await fireEvent.click(screen.getByLabelText('ROLE_3'))
    expect(save.disabled).toBe(false)
    await fireEvent.click(save)
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(body).toEqual({ add: [3], remove: [1] })
  })

  it('keeps the draft and dialog open when the server rejects the diff', async () => {
    server.use(http.patch('*/api/v1/users/12/roles', () => HttpResponse.json({ detail: 'Invalid assignment' }, { status: 400 })))
    const view = await setup()
    await fireEvent.click(screen.getByLabelText('ROLE_3'))
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Invalid assignment')
    expect((screen.getByLabelText('ROLE_3') as HTMLInputElement).checked).toBe(true)
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('disables cached role choices until user detail is refreshed on reopening', async () => {
    let delay = false
    let release: (() => void) | undefined
    let started: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    const sent = new Promise<void>(resolve => { started = resolve })
    server.use(http.get('*/api/v1/users/12', async () => {
      if (delay) { started?.(); await pending }
      return HttpResponse.json({ success: true, data: user })
    }))
    const view = await setup()
    delay = true
    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })
    await sent
    const checkbox = screen.queryByLabelText('ROLE_1') as HTMLInputElement | null
    if (checkbox) expect(checkbox.disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    release?.()
    await waitFor(() => expect((screen.getByLabelText('ROLE_1') as HTMLInputElement).disabled).toBe(false))
    expect(screen.getByRole('dialog', { name: /Manage Roles/ })).toBeTruthy()
  })

  it('does not close a newer opening after an old save finishes', async () => {
    let release: (() => void) | undefined
    let started: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    const sent = new Promise<void>(resolve => { started = resolve })
    server.use(http.patch('*/api/v1/users/12/roles', async () => {
      started?.()
      await pending
      return HttpResponse.json({ success: true, data: user })
    }))
    const view = await setup()
    await fireEvent.click(screen.getByLabelText('ROLE_3'))
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await sent
    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })
    const save = screen.getByRole('button', { name: 'Save' })
    release?.()
    await waitFor(() => expect(save.classList.contains('v-btn--loading')).toBe(false))
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByRole('dialog', { name: /Manage Roles/ })).toBeTruthy()
  })

  it('closes when the user has been removed', async () => {
    server.use(http.get('*/api/v1/users/12', () => HttpResponse.json({ detail: 'Not found' }, { status: 404 })))
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().setToken(token)
    const view = render(ManageRolesDialog, { props: { user, modelValue: true }, global: { plugins: [
      pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }], createVuetify({ components }),
    ] } })
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
  })
})
