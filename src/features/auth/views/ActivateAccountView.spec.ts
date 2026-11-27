import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import ActivateAccountView from './ActivateAccountView.vue'

const server = setupServer()
const Empty = { template: '<div />' }

async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/activate-account', component: Empty }, { path: '/login', component: Empty },
  ] })
  await router.push('/activate-account?email=alex%40example.com')
  await router.isReady()
  const view = render(ActivateAccountView, { global: { plugins: [
    pinia, router, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) }],
    createVuetify({ components }),
  ] } })
  return { view, router }
}

describe('ActivateAccountView', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it.each(['12345', '12ab56'])('rejects invalid OTP %s without a request', async (code) => {
    let calls = 0
    server.use(http.post('*/api/v1/auth/activate-account', () => { calls++; return HttpResponse.json({}) }))
    const { view } = await setup()
    await fireEvent.update(view.getByLabelText('Activation code'), code)
    await fireEvent.click(view.getByRole('button', { name: 'Activate account' }))
    await view.findByText('Enter the 6-digit code')
    expect(calls).toBe(0)
  })

  it('submits the email and six-digit code and navigates to login', async () => {
    let body: unknown
    server.use(http.post('*/api/v1/auth/activate-account', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ success: true, data: { id: 1, enabled: true } })
    }))
    const { view, router } = await setup()
    expect((view.getByLabelText('Email') as HTMLInputElement).value).toBe('alex@example.com')
    await fireEvent.update(view.getByLabelText('Activation code'), '012345')
    await fireEvent.click(view.getByRole('button', { name: 'Activate account' }))
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(body).toEqual({ email: 'alex@example.com', activation_code: '012345' })
  })

  it('displays an expired-code response and stays on the form', async () => {
    server.use(http.post('*/api/v1/auth/activate-account', () =>
      HttpResponse.json({ detail: 'Code expired' }, { status: 400 })))
    const { view, router } = await setup()
    await fireEvent.update(view.getByLabelText('Activation code'), '012345')
    await fireEvent.click(view.getByRole('button', { name: 'Activate account' }))
    await view.findByText('Code expired')
    expect(router.currentRoute.value.path).toBe('/activate-account')
  })
})
