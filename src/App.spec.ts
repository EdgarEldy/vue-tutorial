import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { api } from '@/plugins/axios'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import App from './App.vue'

vi.mock('@/plugins/axios', () => ({ api: { get: vi.fn(), post: vi.fn() } }))
const router = vi.hoisted(() => ({
  isReady: vi.fn(),
  replace: vi.fn(),
  currentRoute: { value: { fullPath: '/profile', meta: { requiresAuth: true } } },
}))
vi.mock('vue-router', () => ({ useRouter: () => router }))

function token(): string {
  const payload = btoa(JSON.stringify({
    sub: 'alex',
    jti: 'session',
    roles: [],
    permissions: [],
    exp: Math.floor(Date.now() / 1000) + 3600,
  }))
  return `header.${payload}.signature`
}

describe('startup session verification', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    setActivePinia(createPinia())
    vi.resetAllMocks()
    router.isReady.mockResolvedValue(undefined)
    router.replace.mockResolvedValue(undefined)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('clears a restored token rejected by the server', async () => {
    const storedToken = token()
    window.localStorage.setItem('vue-tutorial-token', storedToken)
    vi.mocked(api.get).mockRejectedValue(new AppError('UNAUTHENTICATED', 401, 'Unauthorized'))

    render(App, { global: { stubs: ['v-app', 'v-alert', 'RouterView'] } })
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me', { timeout: 10_000 }))
    await waitFor(() => expect(useAuthStore().token).toBeNull())
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
  })

  it('does not request verification without a stored session', () => {
    render(App, { global: { stubs: ['v-app', 'RouterView'] } })

    expect(api.get).not.toHaveBeenCalled()
  })

  it('keeps a restored session when verification succeeds', async () => {
    const storedToken = token()
    window.localStorage.setItem('vue-tutorial-token', storedToken)
    vi.mocked(api.get).mockResolvedValue({ data: {} })

    render(App, { global: { stubs: ['v-app', 'RouterView'] } })

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me', { timeout: 10_000 }))
    expect(useAuthStore().token).toBe(storedToken)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(storedToken)
  })

  it('clears the session and redirects after a server error', async () => {
    const storedToken = token()
    window.localStorage.setItem('vue-tutorial-token', storedToken)
    vi.mocked(api.get).mockRejectedValue(new AppError('SERVER', 500, 'An unexpected server error occurred. Please try again.'))
    const view = render(App, {
      global: {
        stubs: {
          'v-app': { template: '<div><slot /></div>' },
          'v-alert': { template: '<div><slot /></div>' },
          'v-snackbar': true,
          RouterView: true,
        },
      },
    })

    await view.findByText('Unable to verify your session. Please sign in again.')
    expect(useAuthStore().token).toBeNull()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
    expect(router.replace).toHaveBeenCalledWith({ path: '/login', query: { returnUrl: '/profile' } })
  })

  it('clears the session when the network is unavailable', async () => {
    const storedToken = token()
    window.localStorage.setItem('vue-tutorial-token', storedToken)
    vi.mocked(api.get).mockRejectedValue(new AppError('NETWORK', 0, 'Unable to connect. Please try again.'))
    const view = render(App, {
      global: {
        stubs: {
          'v-app': { template: '<div><slot /></div>' },
          'v-alert': { template: '<div><slot /></div>' },
          'v-snackbar': true,
          RouterView: true,
        },
      },
    })

    await view.findByText('Unable to verify your session. Please sign in again.')
    expect(useAuthStore().token).toBeNull()
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
    expect(router.replace).toHaveBeenCalledWith({ path: '/login', query: { returnUrl: '/profile' } })
  })

  it('does not render a protected route until verification succeeds', async () => {
    window.localStorage.setItem('vue-tutorial-token', token())
    let finish: (value: { data: object }) => void = () => {}
    vi.mocked(api.get).mockReturnValue(new Promise((resolve) => { finish = resolve }))
    const view = render(App, { global: { stubs: {
      'v-app': { template: '<div><slot /></div>' },
      'v-alert': true,
      'v-snackbar': true,
      'v-main': { template: '<main><slot /></main>' },
      'v-progress-circular': { template: '<div aria-label="Verifying session" />' },
      RouterView: { template: '<div>Protected content</div>' },
    } } })

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me', { timeout: 10_000 }))
    expect(view.queryByText('Protected content')).toBeNull()
    expect(view.getByLabelText('Verifying session')).toBeTruthy()
    finish({ data: {} })
    await view.findByText('Protected content')
  })

  it('warns when stored credentials cannot be removed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    useAuthStore().setToken(token())
    const view = render(App, {
      global: {
        stubs: {
          'v-app': { template: '<div><slot /></div>' },
          'v-alert': { template: '<div><slot /></div>' },
          RouterView: true,
        },
      },
    })

    useAuthStore().clearToken()

    await waitFor(() => {
      expect(view.getByText(/Old credentials may remain/)).toBeTruthy()
    })

  })

})
