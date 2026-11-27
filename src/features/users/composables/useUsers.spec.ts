import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { defineComponent, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import { useUser, useUsers } from './useUsers'

const server = setupServer()
const user = { id: 12, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: [] }
const token = (roles: string[]) => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'users-query', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
const Harness = defineComponent({
  setup() {
    const params = ref({ page: 0, size: 10 })
    const id = ref<number | null>(null)
    return { params, id, query: useUsers(params), detail: useUser(id) }
  },
  template: `<div>
    <span v-if="query.isLoading.value">loading</span>
    <span v-if="query.isError.value">error</span>
    <span v-if="query.data.value">list: {{ query.data.value.content[0]?.username ?? 'empty' }}</span>
    <span v-if="detail.data.value">detail: {{ detail.data.value.username }}</span>
    <button @click="query.refetch()">retry</button>
    <button @click="params.page++">next</button>
    <button @click="id = 12">detail</button>
  </div>`,
})

function setup(roles: string[] = ['ADMIN']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(roles))
  return render(Harness, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }]] } })
}

describe('useUsers', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => localStorage.clear())
  afterEach(() => { cleanup(); server.resetHandlers() })

  it('exposes loading, data, refetch and reactive pagination', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    const pages: string[] = []
    server.use(http.get('*/api/v1/users', async ({ request }) => {
      pages.push(new URL(request.url).searchParams.get('page') ?? '')
      await pending
      return HttpResponse.json({ success: true, data: { content: [user], page: 0, size: 10, totalElements: 1, totalPages: 1 } })
    }))
    const view = setup()
    expect(view.getByText('loading')).toBeTruthy()
    release?.()
    await view.findByText('list: alex')
    expect(view.queryByText('loading')).toBeNull()
    await fireEvent.click(view.getByText('retry'))
    await waitFor(() => expect(pages).toEqual(['0', '0']))
    await fireEvent.click(view.getByText('next'))
    await waitFor(() => expect(pages).toEqual(['0', '0', '1']))
  })

  it('exposes an error and recovers after retry', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/users', () => {
      calls++
      return calls === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json({ success: true, data: { content: [user] } })
    }))
    const view = setup()
    await view.findByText('error')
    await fireEvent.click(view.getByText('retry'))
    await view.findByText('list: alex')
    expect(calls).toBe(2)
  })

  it('loads detail only after an ID is selected', async () => {
    let calls = 0
    server.use(
      http.get('*/api/v1/users', () => HttpResponse.json({ success: true, data: { content: [] } })),
      http.get('*/api/v1/users/12', () => { calls++; return HttpResponse.json({ success: true, data: user }) }),
    )
    const view = setup()
    expect(calls).toBe(0)
    await fireEvent.click(view.getByText('detail'))
    await view.findByText('detail: alex')
    await view.findByText('list: empty')
    expect(calls).toBe(1)
  })

  it('does not fetch users for non-admin sessions', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/users', () => { calls++; return HttpResponse.json({}) }))
    const view = setup([])
    await fireEvent.click(view.getByText('detail'))
    await new Promise(resolve => setTimeout(resolve, 30))
    expect(calls).toBe(0)
  })
})
