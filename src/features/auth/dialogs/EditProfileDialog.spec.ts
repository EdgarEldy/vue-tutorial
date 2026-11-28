import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import { useSnackbar } from '@/composables/useSnackbar'
import EditProfileDialog from './EditProfileDialog.vue'

const server = setupServer()
const user = { id: 12, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: [] }
const token = () => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'profile', roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token())
  const view = render(EditProfileDialog, { props: { user, modelValue: false }, global: { plugins: [
    pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) }],
    createVuetify({ components }),
  ] } })
  await view.rerender({ modelValue: true })
  await screen.findByText('Edit profile')
  return view
}

describe('EditProfileDialog', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), {
      width: 1024, height: 768, offsetLeft: 0, offsetTop: 0,
    }))
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('prefills the draft and rejects invalid fields', async () => {
    let calls = 0
    server.use(http.put('*/api/v1/users/12', () => { calls++; return HttpResponse.json({}) }))
    await setup()
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('alex')
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('alex@example.com')
    await fireEvent.update(screen.getByLabelText('Username'), 'ab')
    await fireEvent.update(screen.getByLabelText('Email'), 'invalid')
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Username must be 3 to 50 characters')
    await screen.findByText('Enter a valid email address')
    expect(calls).toBe(0)
  })

  it('sends changes and closes after success', async () => {
    let body: unknown
    server.use(http.put('*/api/v1/users/12', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ success: true, data: { ...user, username: 'new-name' } })
    }))
    const view = await setup()
    await fireEvent.update(screen.getByLabelText('Username'), 'new-name')
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(body).toEqual({ username: 'new-name', email: 'alex@example.com' })
  })

  it('disables cancellation and shows pending state while saving', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>((resolve) => { release = resolve })
    server.use(http.put('*/api/v1/users/12', async () => {
      await pending
      return HttpResponse.json({ success: true, data: user })
    }))
    const view = await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true))
    expect(screen.getByRole('button', { name: 'Save' }).classList.contains('v-btn--loading')).toBe(true)
    release?.()
    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
  })

  it('prefills the draft when the dialog is initially open', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().setToken(token())
    render(EditProfileDialog, { props: { user, modelValue: true }, global: { plugins: [
      pinia, [VueQueryPlugin, { queryClient: new QueryClient() }], createVuetify({ components }),
    ] } })
    await screen.findByText('Edit profile')
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('alex')
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('alex@example.com')
  })

  it.each([
    [400, 'Invalid profile', { email: 'Email is invalid' }],
    [422, 'Profile not allowed', undefined],
  ])('keeps the editor open for status %s', async (status, detail, fieldErrors) => {
    server.use(http.put('*/api/v1/users/12', () => HttpResponse.json({ detail, fieldErrors }, { status })))
    const view = await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText(detail)
    if (fieldErrors) await screen.findByText(fieldErrors.email)
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByText('Edit profile')).toBeTruthy()
  })

  it('offers reload when an update conflicts', async () => {
    server.use(http.put('*/api/v1/users/12', () => HttpResponse.json({ detail: 'Profile changed' }, { status: 409 })))
    const view = await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Profile changed')
    await fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(view.emitted('reload')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toContainEqual([false])
  })

  it('closes, notifies and reloads when the profile no longer exists', async () => {
    server.use(http.put('*/api/v1/users/12', () => HttpResponse.json({ detail: 'Missing' }, { status: 404 })))
    const view = await setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(view.emitted('update:modelValue')).toContainEqual([false]))
    expect(view.emitted('reload')).toHaveLength(1)
    expect(useSnackbar().message.value).toBe('Profile not found.')
    expect(useSnackbar().visible.value).toBe(true)
  })
})
