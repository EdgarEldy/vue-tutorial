import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { defineComponent } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import { useProfile, useUpdateProfileMutation } from './useProfile'

const server = setupServer()
const user = { id: 12, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: [] }
const token = (jti: string) => `header.${btoa(JSON.stringify({ sub: 'alex', jti, roles: [], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
const Harness = defineComponent({
  setup() {
    const query = useProfile()
    const update = useUpdateProfileMutation()
    return { query, update }
  },
  template: `<div>
    <span v-if="query.isLoading.value">loading</span>
    <span v-if="query.isError.value">error</span>
    <span v-if="query.data.value">{{ query.data.value.username }}</span>
    <button @click="query.refetch()">retry</button>
    <button @click="update.mutate({ id: 12, request: { username: 'updated' } })">update</button>
  </div>`,
})

function setup(authenticated = true) {
  const pinia = createPinia()
  setActivePinia(pinia)
  if (authenticated) useAuthStore().setToken(token('first'))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const view = render(Harness, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: client }]] } })
  return { view, client }
}

describe('useProfile', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => localStorage.clear())
  afterEach(() => { cleanup(); server.resetHandlers() })

  it('loads unwrapped data and refetches on demand', async () => {
    let calls = 0
    let release: (() => void) | undefined
    const pending = new Promise<void>((resolve) => { release = resolve })
    server.use(http.get('*/api/v1/auth/me', async () => {
      calls++
      await pending
      return HttpResponse.json({ success: true, data: user })
    }))
    const { view } = setup()
    expect(view.getByText('loading')).toBeTruthy()
    release?.()
    await view.findByText('alex')
    expect(view.queryByText('loading')).toBeNull()
    await fireEvent.click(view.getByRole('button', { name: 'retry' }))
    await waitFor(() => expect(calls).toBe(2))
  })

  it('exposes an error and recovers after retry', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/auth/me', () => {
      calls++
      return calls === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json({ success: true, data: user })
    }))
    const { view } = setup()
    await view.findByText('error')
    await fireEvent.click(view.getByRole('button', { name: 'retry' }))
    await view.findByText('alex')
    expect(view.queryByText('error')).toBeNull()
    expect(calls).toBe(2)
  })

  it('does not fetch until a session exists', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/auth/me', () => {
      calls++
      return HttpResponse.json({ success: true, data: user })
    }))
    const { view } = setup(false)
    expect(calls).toBe(0)
    useAuthStore().setToken(token('first'))
    await view.findByText('alex')
    expect(calls).toBe(1)
  })

  it('updates the profile cache only for the current session', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>((resolve) => { release = resolve })
    const secondToken = token('second')
    server.use(
      http.get('*/api/v1/auth/me', ({ request }) => {
        const name = request.headers.get('authorization') === `Bearer ${secondToken}` ? 'other-user' : 'alex'
        return HttpResponse.json({ success: true, data: { ...user, username: name } })
      }),
      http.put('*/api/v1/users/12', async () => {
        await pending
        return HttpResponse.json({ success: true, data: { ...user, username: 'updated' } })
      }),
    )
    const { view, client } = setup()
    await view.findByText('alex')
    await fireEvent.click(view.getByRole('button', { name: 'update' }))
    await waitFor(() => expect(client.isMutating()).toBe(1))
    useAuthStore().setToken(secondToken)
    await view.findByText('other-user')
    release?.()
    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(view.getByText('other-user')).toBeTruthy()
    expect(client.getQueryData(['auth', 'me', 'second'])).toMatchObject({ username: 'other-user' })
  })
})
