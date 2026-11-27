import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import { useSnackbar } from '@/composables/useSnackbar'
import EditUserDialog from './EditUserDialog.vue'

const server = setupServer()
const user = { id: 12, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: [] }
const token = `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'edit-user', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
async function setup(open = false) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token)
  const view = render(EditUserDialog, { props: { user, modelValue: open }, global: { plugins: [
    pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }], createVuetify({ components }),
  ] } })
  if (!open) await view.rerender({ modelValue: true })
  await screen.findByText('Edit user')
  return view
}

describe('EditUserDialog', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
    server.use(http.get('*/api/v1/users/12', () => HttpResponse.json({ success: true, data: user })))
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('prefills the user and enforces form rules', async () => {
    await setup()
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('alex')
    await fireEvent.update(screen.getByLabelText('Email'), 'invalid')
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Enter a valid email address')
  })

  it('sends valid fields and closes after success', async () => {
    let body: unknown
    server.use(http.put('*/api/v1/users/12', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ success: true, data: user })
    }))
    const view = await setup()
    await fireEvent.update(screen.getByLabelText('Username'), 'new-name')
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(body).toEqual({ username: 'new-name', email: 'alex@example.com' })
  })

  it.each([400, 422])('keeps the form open with backend feedback for %s', async status => {
    server.use(http.put('*/api/v1/users/12', () => HttpResponse.json({ detail: 'Rejected', fieldErrors: { email: 'Email unavailable' } }, { status })))
    const view = await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Rejected')
    await screen.findByText('Email unavailable')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('prefills an editor mounted initially open', async () => {
    await setup(true)
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('alex')
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('alex@example.com')
  })

  it('keeps unsaved changes when the same user is refreshed', async () => {
    const view = await setup(true)
    await fireEvent.update(screen.getByLabelText('Username'), 'draft-name')
    await view.rerender({ user: { ...user, email: 'new@example.com' } })
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('draft-name')
  })

  it('ignores a previous save after the editor is reopened', async () => {
    let release: (() => void) | undefined
    let started: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    const sent = new Promise<void>(resolve => { started = resolve })
    server.use(http.put('*/api/v1/users/12', async () => {
      started?.()
      await pending
      return HttpResponse.json({ success: true, data: user })
    }))
    const view = await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await sent
    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })
    await fireEvent.update(screen.getByLabelText('Username'), 'new-draft')
    const save = screen.getByRole('button', { name: 'Save' })
    release?.()
    await waitFor(() => expect(save.classList.contains('v-btn--loading')).toBe(false))
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('new-draft')
    expect(screen.getByRole('dialog', { name: 'Edit user' })).toBeTruthy()
  })

  it('closes and reports a missing user', async () => {
    server.use(http.put('*/api/v1/users/12', () => HttpResponse.json({ detail: 'Not found' }, { status: 404 })))
    const view = await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(useSnackbar().message.value).toBe('User no longer exists.')
  })

  it('leaves forbidden notifications to the interceptor', async () => {
    server.use(http.put('*/api/v1/users/12', () => HttpResponse.json({ detail: 'Forbidden' }, { status: 403 })))
    const view = await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(useSnackbar().message.value).toBe('Access denied'))
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })
})
