import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import ResetPasswordView from './ResetPasswordView.vue'

const server = setupServer()
const Empty = { template: '<div />' }

async function setup(path = '/reset-password?token=reset%2Btoken') {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/reset-password', component: Empty }, { path: '/login', component: Empty },
  ] })
  await router.push(path)
  await router.isReady()
  const view = render(ResetPasswordView, { global: { plugins: [
    pinia, router, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) }],
    createVuetify({ components }),
  ] } })
  return { view, router }
}

describe('ResetPasswordView', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('toggles new and confirmation password visibility independently', async () => {
    const { view } = await setup()
    const password = view.getByLabelText('New password')
    const confirmation = view.getByLabelText('Confirm password')
    await fireEvent.update(password, 'example')
    await fireEvent.update(confirmation, 'example')
    expect(password.getAttribute('type')).toBe('password')
    expect(confirmation.getAttribute('type')).toBe('password')

    await fireEvent.click(view.getByRole('button', { name: 'Show new password' }))
    expect(password.getAttribute('type')).toBe('text')
    expect(confirmation.getAttribute('type')).toBe('password')
    await fireEvent.click(view.getByRole('button', { name: 'Show confirm password' }))
    expect(confirmation.getAttribute('type')).toBe('text')
    await fireEvent.click(view.getByRole('button', { name: 'Hide confirm password' }))
    expect(password.getAttribute('type')).toBe('text')
    expect(confirmation.getAttribute('type')).toBe('password')
    expect((password as HTMLInputElement).value).toBe('example')
  })

  it('rejects a mismatched confirmation without calling the API', async () => {
    let calls = 0
    server.use(http.post('*/api/v1/auth/reset-password', () => { calls++; return new HttpResponse(null) }))
    const { view } = await setup()
    await fireEvent.update(view.getByLabelText('New password'), 'example')
    await fireEvent.update(view.getByLabelText('Confirm password'), 'different')
    await fireEvent.click(view.getByRole('button', { name: 'Reset password' }))
    await view.findByText('Passwords must match')
    expect(calls).toBe(0)
  })

  it('rejects a missing token before calling the API', async () => {
    let calls = 0
    server.use(http.post('*/api/v1/auth/reset-password', () => { calls++; return new HttpResponse(null) }))
    const { view } = await setup('/reset-password')
    await fireEvent.update(view.getByLabelText('New password'), 'example')
    await fireEvent.update(view.getByLabelText('Confirm password'), 'example')
    await fireEvent.click(view.getByRole('button', { name: 'Reset password' }))
    await view.findByText('This reset link is invalid. Please request a new one.')
    expect(calls).toBe(0)
  })

  it('passes the query token separately and redirects after success', async () => {
    let queryToken: string | null = null
    let body: unknown
    server.use(http.post('*/api/v1/auth/reset-password', async ({ request }) => {
      queryToken = new URL(request.url).searchParams.get('token')
      body = await request.json()
      return new HttpResponse(null, { status: 200 })
    }))
    const { view, router } = await setup()
    await fireEvent.update(view.getByLabelText('New password'), 'example')
    await fireEvent.update(view.getByLabelText('Confirm password'), 'example')
    await fireEvent.click(view.getByRole('button', { name: 'Reset password' }))
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(queryToken).toBe('reset+token')
    expect(body).toEqual({ new_password: 'example', confirm_password: 'example' })
  })

  it('shows an expired-token error without navigation', async () => {
    server.use(http.post('*/api/v1/auth/reset-password', () =>
      HttpResponse.json({ detail: 'Token expired' }, { status: 400 })))
    const { view, router } = await setup()
    await fireEvent.update(view.getByLabelText('New password'), 'example')
    await fireEvent.update(view.getByLabelText('Confirm password'), 'example')
    await fireEvent.click(view.getByRole('button', { name: 'Reset password' }))
    await view.findByText('Token expired')
    expect(router.currentRoute.value.path).toBe('/reset-password')
  })
})
