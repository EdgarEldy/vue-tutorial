import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import RegisterView from './RegisterView.vue'

const server = setupServer()
const Empty = { template: '<div />' }

async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/register', component: Empty }, { path: '/login', component: Empty },
    { path: '/activate-account', component: Empty },
  ] })
  await router.push('/register')
  await router.isReady()
  const view = render(RegisterView, { global: { plugins: [
    pinia, router, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) }],
    createVuetify({ components }),
  ] } })
  return { view, router }
}

async function fill(view: Awaited<ReturnType<typeof setup>>['view']) {
  await fireEvent.update(view.getByLabelText('First name'), 'Alex')
  await fireEvent.update(view.getByLabelText('Last name'), 'Lee')
  await fireEvent.update(view.getByLabelText('Username'), 'alex')
  await fireEvent.update(view.getByLabelText('Email'), 'alex@example.com')
  await fireEvent.update(view.getByLabelText('Password', { exact: true }), 'example')
  await fireEvent.update(view.getByLabelText('Confirm password'), 'example')
}

describe('RegisterView', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('toggles password and confirmation visibility independently', async () => {
    const { view } = await setup()
    const password = view.getByLabelText('Password', { exact: true })
    const confirmation = view.getByLabelText('Confirm password', { exact: true })
    await fireEvent.update(password, 'example')
    await fireEvent.update(confirmation, 'example')
    expect(password.getAttribute('type')).toBe('password')
    expect(confirmation.getAttribute('type')).toBe('password')

    await fireEvent.click(view.getByRole('button', { name: 'Show password' }))
    expect(password.getAttribute('type')).toBe('text')
    expect(confirmation.getAttribute('type')).toBe('password')
    await fireEvent.click(view.getByRole('button', { name: 'Show confirm password' }))
    expect(confirmation.getAttribute('type')).toBe('text')
    await fireEvent.click(view.getByRole('button', { name: 'Hide password' }))
    expect(password.getAttribute('type')).toBe('password')
    expect(confirmation.getAttribute('type')).toBe('text')
    expect((confirmation as HTMLInputElement).value).toBe('example')
  })

  it('requires all six fields and checks password confirmation', async () => {
    const { view } = await setup()
    await fireEvent.click(view.getByRole('button', { name: 'Create account' }))
    await view.findByText('First name is required')
    await view.findByText('Last name is required')
    await view.findByText('Username must be 3 to 50 characters')
    await view.findByText('Enter a valid email address')
    await view.findByText('Password is required')
    await view.findByText('Passwords must match')
    await fill(view)
    await fireEvent.update(view.getByLabelText('Confirm password'), 'different')
    await fireEvent.click(view.getByRole('button', { name: 'Create account' }))
    await view.findByText('Passwords must match')
  })

  it('posts the six fields and passes the email to activation', async () => {
    let body: unknown
    server.use(http.post('*/api/v1/auth/register', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ success: true, data: { id: 1, enabled: false } })
    }))
    const { view, router } = await setup()
    await fill(view)
    await fireEvent.click(view.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/activate-account'))
    expect(router.currentRoute.value.query.email).toBe('alex@example.com')
    expect(body).toEqual({ first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', password: 'example', confirm_password: 'example' })
  })

  it.each([400, 422])('displays field errors for status %s without navigating', async (status) => {
    server.use(http.post('*/api/v1/auth/register', () => HttpResponse.json({
      detail: 'Registration rejected', fieldErrors: { email: 'Email unavailable' },
    }, { status })))
    const { view, router } = await setup()
    await fill(view)
    await fireEvent.click(view.getByRole('button', { name: 'Create account' }))
    await view.findByText('Email unavailable')
    expect(view.getByText('Registration rejected')).toBeTruthy()
    expect(router.currentRoute.value.path).toBe('/register')
  })
})
