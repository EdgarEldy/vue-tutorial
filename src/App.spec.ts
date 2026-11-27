import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { api } from '@/plugins/axios'
import { useAuthStore } from '@/stores/auth'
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

  it('verifies a restored token and clears it when verification fails', async () => {
    const storedToken = token()
    window.localStorage.setItem('vue-tutorial-token', storedToken)
    vi.mocked(api.get).mockRejectedValue(new Error('unavailable'))
    const view = render(App, {
      global: {
        stubs: {
          'v-app': { template: '<div><slot /></div>' },
          'v-alert': { template: '<div><slot /></div>' },
          RouterView: true,
        },
      },
    })

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me'))
    await waitFor(() => expect(useAuthStore().token).toBeNull())
    expect(window.localStorage.getItem('vue-tutorial-token')).toBeNull()
    await waitFor(() => {
      expect(view.getByText('Unable to verify your session. Please sign in again.')).toBeTruthy()
    })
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
