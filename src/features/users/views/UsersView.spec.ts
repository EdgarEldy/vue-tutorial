import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import UsersView from './UsersView.vue'

const server = setupServer()
const user = { id: 12, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: [] }
const page = (content: typeof user[]) => ({ content, page: 0, size: 10, totalElements: content.length, totalPages: 1 })
const token = (roles: string[]) => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'users-view', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
function setup(roles: string[] = ['ADMIN']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(roles))
  return render(UsersView, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) }], createVuetify({ components })] } })
}

describe('UsersView', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0 }))
    server.use(
      http.get('*/api/v1/auth/me', () => HttpResponse.json({ success: true, data: user })),
      http.get('*/api/v1/roles', () => HttpResponse.json({ success: true, data: page([]) })),
    )
  })
  afterEach(() => { cleanup(); server.resetHandlers(); vi.unstubAllGlobals() })

  it('displays loading followed by an empty state', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(http.get('*/api/v1/users', async () => { await pending; return HttpResponse.json({ success: true, data: page([]) }) }))
    const view = setup()
    expect(view.container.querySelector('.v-data-table-progress')).toBeTruthy()
    release?.()
    await view.findByText('No users found.')
  })

  it('shows an error and retries the list', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/users', () => {
      calls++
      return calls === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json({ success: true, data: page([user]) })
    }))
    const view = setup()
    await view.findByText('Unable to load users.')
    expect(view.queryByText('No users found.')).toBeNull()
    await fireEvent.click(view.getByRole('button', { name: /retry/i }))
    await view.findByText('Alex Lee')
  })

  it('disables locking the current account and does not send a lock request', async () => {
    let lockCalls = 0
    server.use(
      http.get('*/api/v1/users', () => HttpResponse.json({ success: true, data: page([user]) })),
      http.patch('*/api/v1/users/12/lock', () => { lockCalls++; return HttpResponse.json({ success: true, data: user }) }),
    )
    const view = setup()
    await view.findByText('Alex Lee')
    await fireEvent.click(await view.findByRole('button', { name: 'User actions' }))
    const lock = await screen.findByText('Lock')
    expect(lock.closest('.v-list-item')?.classList.contains('v-list-item--disabled')).toBe(true)
    await fireEvent.click(lock)
    expect(lockCalls).toBe(0)
  })

  it('renders accounts with missing names instead of crashing the table', async () => {
    server.use(http.get('*/api/v1/users', () => HttpResponse.json({
      success: true, data: { ...page([]), content: [{ ...user, first_name: null, last_name: null }], totalElements: 1 },
    })))
    const view = setup()

    await view.findByText('alex')
    expect(view.getByText('alex@example.com')).toBeTruthy()
    expect(view.getByRole('button', { name: 'User actions' })).toBeTruthy()
  })

  it('requests the next server page when table pagination changes', async () => {
    const pages: string[] = []
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    server.use(http.get('*/api/v1/users', async ({ request }) => {
      const current = new URL(request.url).searchParams.get('page') ?? ''
      pages.push(current)
      if (current === '1') await pending
      const row = current === '1' ? { ...user, id: 13, first_name: 'Bea' } : user
      return HttpResponse.json({ success: true, data: { ...page([row]), page: Number(current), totalElements: 21, totalPages: 3 } })
    }))
    const view = setup()
    await view.findByText('Alex Lee')
    await fireEvent.click(view.getByRole('button', { name: /next page/i }))
    await waitFor(() => expect(pages).toContain('1'))
    expect(view.getByText('21 users total')).toBeTruthy()
    release?.()
    await view.findByText('Bea Lee')
    expect(view.queryByText('Alex Lee')).toBeNull()
    expect(view.container.textContent).toMatch(/11\s*[-–]\s*20\s+of\s+21/)
  })

  it('explains a profile failure and retries while keeping self-lock disabled', async () => {
    let calls = 0
    server.use(
      http.get('*/api/v1/users', () => HttpResponse.json({ success: true, data: page([user]) })),
      http.get('*/api/v1/auth/me', () => {
        calls++
        return calls === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json({ success: true, data: user })
      }),
    )
    const view = setup()
    await view.findByText('Locking is disabled until your account can be verified.')
    await fireEvent.click(await view.findByRole('button', { name: 'User actions' }))
    const lock = await screen.findByText('Lock')
    expect(lock.closest('.v-list-item')?.classList.contains('v-list-item--disabled')).toBe(true)
    await fireEvent.click(view.getByRole('button', { name: /retry/i }))
    await waitFor(() => expect(view.queryByText('Locking is disabled until your account can be verified.')).toBeNull())
    expect(lock.closest('.v-list-item')?.classList.contains('v-list-item--disabled')).toBe(true)
  })

  it('hides admin actions for a non-admin session', async () => {
    const view = setup([])
    await waitFor(() => expect(view.queryByRole('button', { name: 'User actions' })).toBeNull())
  })
})
