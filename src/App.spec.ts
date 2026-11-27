import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { api } from '@/plugins/axios'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import App from './App.vue'

vi.mock('@/plugins/axios', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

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
    setActivePinia(createPinia())
    vi.resetAllMocks()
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
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me'))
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

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me'))
    expect(useAuthStore().token).toBe(storedToken)
    expect(window.localStorage.getItem('vue-tutorial-token')).toBe(storedToken)
  })

  it('preserves the session and retries verification after a server error', async () => {
    const storedToken = token()
    window.localStorage.setItem('vue-tutorial-token', storedToken)
    vi.mocked(api.get)
      .mockRejectedValueOnce(new AppError('SERVER', 500, 'An unexpected server error occurred. Please try again.'))
      .mockResolvedValue({ data: {} })
    const view = render(App, {
      global: {
        stubs: {
          'v-app': { template: '<div><slot /></div>' },
          'v-alert': { template: '<div><slot /></div>' },
          'v-btn': { template: '<button><slot /></button>' },
          'v-snackbar': true,
          RouterView: true,
        },
      },
    })

    await view.findByText('Unable to verify your session. Check your connection and try again.')
    expect(useAuthStore().token).toBe(storedToken)
    await fireEvent.click(view.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(view.queryByText('Unable to verify your session. Check your connection and try again.')).toBeNull())
    expect(useAuthStore().token).toBe(storedToken)
  })

  it('preserves the session and offers retry when the network is unavailable', async () => {
    const storedToken = token()
    window.localStorage.setItem('vue-tutorial-token', storedToken)
    vi.mocked(api.get).mockRejectedValue(new AppError('NETWORK', 0, 'Unable to connect. Please try again.'))
    const view = render(App, {
      global: {
        stubs: {
          'v-app': { template: '<div><slot /></div>' },
          'v-alert': { template: '<div><slot /></div>' },
          'v-btn': { template: '<button><slot /></button>' },
          'v-snackbar': true,
          RouterView: true,
        },
      },
    })

    await view.findByText('Unable to verify your session. Check your connection and try again.')
    expect(useAuthStore().token).toBe(storedToken)
    expect(view.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })

  it('warns when stored credentials cannot be removed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked')
    })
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
