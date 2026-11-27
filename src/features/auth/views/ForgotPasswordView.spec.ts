import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import ForgotPasswordView from './ForgotPasswordView.vue'

const server = setupServer()
const Empty = { template: '<div />' }

describe('ForgotPasswordView', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it.each(['known@example.com', 'unknown@example.com'])('shows the same neutral confirmation for %s', async (email) => {
    let body: unknown
    server.use(http.post('*/api/v1/auth/forgot-password', async ({ request }) => {
      body = await request.json()
      return new HttpResponse(null, { status: 200 })
    }))
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/forgot-password', component: Empty }, { path: '/login', component: Empty },
    ] })
    await router.push('/forgot-password')
    await router.isReady()
    const view = render(ForgotPasswordView, { global: { plugins: [
      pinia, router, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) }],
      createVuetify({ components }),
    ] } })
    await fireEvent.update(view.getByLabelText('Email'), email)
    await fireEvent.click(view.getByRole('button', { name: 'Send reset link' }))
    await view.findByText('If an account exists for this email, a reset link has been sent.')
    expect(body).toEqual({ email })
    expect(view.queryByRole('button', { name: 'Send reset link' })).toBeNull()
  })
})
