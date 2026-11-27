import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import ProfileView from './ProfileView.vue'

const server = setupServer()
const user = { id: 12, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: [] }
const token = (roles: string[] = ['ADMIN']) => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'profile', roles, permissions: ['PRODUCT:READ'], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`

function setup(roles: string[] = ['ADMIN']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(roles))
  return render(ProfileView, { global: { plugins: [
    pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }],
    createVuetify({ components }),
  ] } })
}

describe('ProfileView', () => {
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

  it('shows loading before account information and JWT permissions', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>((resolve) => { release = resolve })
    server.use(http.get('*/api/v1/auth/me', async () => {
      await pending
      return HttpResponse.json({ success: true, data: user })
    }))
    const view = setup()
    expect(view.getByText('Loading profile')).toBeTruthy()
    release?.()
    await view.findByText('Alex Lee')
    expect(view.getByText('ADMIN')).toBeTruthy()
    expect(view.getByText('PRODUCT:READ')).toBeTruthy()
    expect((view.getByLabelText('Username') as HTMLInputElement).value).toBe('alex')
    expect(view.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })

  it('shows the remaining profile information when the first name is null', async () => {
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.json({
      success: true, data: { ...user, first_name: null },
    })))
    const view = setup()

    await view.findByText('Your profile is missing a first or last name.')
    expect(view.getByRole('heading', { name: 'Lee' })).toBeTruthy()
    expect(view.getByText('L')).toBeTruthy()
    expect((view.getByLabelText('Username') as HTMLInputElement).value).toBe('alex')
    expect(view.getByText('PRODUCT:READ')).toBeTruthy()
  })

  it('uses the username when both names are missing', async () => {
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.json({
      success: true, data: { ...user, first_name: null, last_name: null },
    })))
    const view = setup()

    await view.findByText('Your profile is missing a first or last name.')
    expect(view.getByRole('heading', { name: 'alex' })).toBeTruthy()
    expect(view.getByText('A')).toBeTruthy()
  })

  it('shows an error and retries the profile request', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/auth/me', () => {
      calls++
      return calls === 1
        ? HttpResponse.json({ detail: 'Unavailable' }, { status: 500 })
        : HttpResponse.json({ success: true, data: user })
    }))
    const view = setup()
    await view.findByText('An unexpected server error occurred. Please try again.')
    await fireEvent.click(view.getByRole('button', { name: /retry/i }))
    await view.findByText('Alex Lee')
    expect(calls).toBe(2)
  })

  it('shows a distinct not-found state for a missing profile', async () => {
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.json({ detail: 'Missing' }, { status: 404 })))
    const view = setup()
    await waitFor(() => expect(view.getByText('Profile not found.')).toBeTruthy())
  })

  it('opens the editor with the loaded profile', async () => {
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.json({ success: true, data: user })))
    const view = setup()
    await view.findByText('Alex Lee')
    await fireEvent.click(view.getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog')
    expect((within(dialog).getByLabelText('Username') as HTMLInputElement).value).toBe('alex')
    expect((within(dialog).getByLabelText('Email') as HTMLInputElement).value).toBe('alex@example.com')
  })

  it('keeps profile reads available but hides the admin-only edit action', async () => {
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.json({ success: true, data: user })))
    const view = setup([])

    await view.findByText('Alex Lee')

    expect(view.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(view.getByText('Only administrators can edit profile information.')).toBeTruthy()
    expect((view.getByLabelText('Username') as HTMLInputElement).value).toBe('alex')
  })
})
