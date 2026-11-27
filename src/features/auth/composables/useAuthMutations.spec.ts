import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { defineComponent } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import { useLogoutMutation, useMeMutation } from './useAuthMutations'

const server = setupServer()
const token = () => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'session', roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
const Harness = defineComponent({
  setup() {
    return { logout: useLogoutMutation(), me: useMeMutation() }
  },
  template: `<div>
    <button @click="logout.mutate()">logout</button>
    <button @click="me.mutate()">me</button>
    <span v-if="logout.isPending.value">logging out</span>
    <span v-if="me.data.value">{{ me.data.value.username }}</span>
  </div>`,
})

describe('auth mutations', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useAuthStore().setToken(token())
  })
  afterEach(() => { cleanup(); server.resetHandlers() })

  it('exposes the unwrapped current-user result', async () => {
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.json({ success: true, data: { id: 1, username: 'alex' } })))
    const view = render(Harness, { global: { plugins: [
      [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) }],
    ] } })
    await fireEvent.click(view.getByRole('button', { name: 'me' }))
    await view.findByText('alex')
  })

  it.each([200, 500])('clears local session after logout response %s', async (status) => {
    let authorization: string | null = null
    let release: (() => void) | undefined
    const pending = new Promise<void>((resolve) => { release = resolve })
    server.use(http.post('*/api/v1/auth/logout', async ({ request }) => {
      authorization = request.headers.get('authorization')
      await pending
      return new HttpResponse(null, { status })
    }))
    const accessToken = useAuthStore().token
    const view = render(Harness, { global: { plugins: [
      [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) }],
    ] } })
    await fireEvent.click(view.getByRole('button', { name: 'logout' }))
    await view.findByText('logging out')
    await waitFor(() => expect(authorization).toBe(`Bearer ${accessToken}`))
    release?.()
    await waitFor(() => expect(useAuthStore().isAuthenticated).toBe(false))
    expect(localStorage.getItem('vue-tutorial-token')).toBeNull()
  })
})
