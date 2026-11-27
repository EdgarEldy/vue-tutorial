import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import LoginView from './LoginView.vue'

const server = setupServer()
const Empty = { template: '<div />' }
const jwt = () => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'login', roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

async function setup(path = '/login?returnUrl=%2Fprofile%3Ftab%3Ddetails') {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/login', component: Empty }, { path: '/profile', component: Empty },
    { path: '/categories', component: Empty }, { path: '/register', component: Empty },
    { path: '/forgot-password', component: Empty },
  ] })
  await router.push(path)
  await router.isReady()
  const view = render(LoginView, { global: { plugins: [
    pinia, router, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) }],
    createVuetify({ components }),
  ] } })
  return { view, router }
}

describe('LoginView', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('shows a 401 inline without redirecting or losing returnUrl', async () => {
    let body: unknown
    server.use(http.post('*/api/v1/auth/login', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ detail: 'Invalid credentials' }, { status: 401 })
    }))
    const { view, router } = await setup()
    await fireEvent.update(view.getByLabelText('Email'), 'alex@example.com')
    await fireEvent.update(view.getByLabelText('Password'), 'example')
    await fireEvent.click(view.getByRole('button', { name: 'Sign in' }))
    await view.findByText('Invalid credentials')
    expect(body).toEqual({ email: 'alex@example.com', password: 'example' })
    expect(router.currentRoute.value.fullPath).toBe('/login?returnUrl=%2Fprofile%3Ftab%3Ddetails')
    expect(useAuthStore().isAuthenticated).toBe(false)
  })

  it.each([
    ['/login?returnUrl=%2Fprofile%3Ftab%3Ddetails', '/profile?tab=details'],
    ['/login', '/categories'],
    ['/login?returnUrl=%2F%2Fevil.example', '/categories'],
  ])('establishes a session and redirects safely from %s', async (path, destination) => {
    const accessToken = jwt()
    server.use(http.post('*/api/v1/auth/login', () => HttpResponse.json({
      success: true, data: { access_token: accessToken, refresh_token: 'refresh', token_type: 'Bearer', expires_in: 3600 },
    })))
    const { view, router } = await setup(path)
    await fireEvent.update(view.getByLabelText('Email'), 'alex@example.com')
    await fireEvent.update(view.getByLabelText('Password'), 'example')
    await fireEvent.click(view.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe(destination))
    expect(useAuthStore().token).toBe(accessToken)
  })
})
