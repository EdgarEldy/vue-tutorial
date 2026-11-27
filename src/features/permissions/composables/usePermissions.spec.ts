import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { defineComponent, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import { usePermissions } from './usePermissions'

const server = setupServer()
const permission = { id: 1, resource: 'PRODUCT', action: 'READ' }
const token = (roles: string[]) => `header.${btoa(JSON.stringify({ sub: 'alex', jti: 'permissions-query', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
const Harness = defineComponent({
  setup() {
    const params = ref({ page: 0, size: 10 })
    return { params, query: usePermissions(params) }
  },
  template: `<div>
    <span v-if="query.isLoading.value">loading</span>
    <span v-if="query.isError.value">error</span>
    <span v-if="query.data.value">{{ query.data.value.content[0]?.resource }}</span>
    <button @click="query.refetch()">retry</button><button @click="params.page++">next</button>
  </div>`,
})

function setup(roles: string[] = ['ADMIN']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(roles))
  return render(Harness, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }]] } })
}

describe('usePermissions', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => localStorage.clear())
  afterEach(() => { cleanup(); server.resetHandlers() })

  it('loads data, refetches and responds to pagination changes', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    const pages: string[] = []
    server.use(http.get('*/api/v1/permissions', async ({ request }) => {
      pages.push(new URL(request.url).searchParams.get('page') ?? '')
      await pending
      return HttpResponse.json({ success: true, data: { content: [permission] } })
    }))
    const view = setup()
    expect(view.getByText('loading')).toBeTruthy()
    release?.()
    await view.findByText('PRODUCT')
    expect(view.queryByText('loading')).toBeNull()
    await fireEvent.click(view.getByText('retry'))
    await waitFor(() => expect(pages).toEqual(['0', '0']))
    await fireEvent.click(view.getByText('next'))
    await waitFor(() => expect(pages).toEqual(['0', '0', '1']))
    await waitFor(() => expect(view.queryByText('loading')).toBeNull())
  })

  it('shows an error and recovers on refetch', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/permissions', () => {
      calls++
      return calls === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json({ success: true, data: { content: [permission] } })
    }))
    const view = setup()
    await view.findByText('error')
    await fireEvent.click(view.getByText('retry'))
    await view.findByText('PRODUCT')
    expect(calls).toBe(2)
  })

  it('does not fetch for a non-admin session', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/permissions', () => { calls++; return HttpResponse.json({}) }))
    setup([])
    await new Promise(resolve => setTimeout(resolve, 30))
    expect(calls).toBe(0)
  })
})
