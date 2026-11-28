import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue'
import { defineComponent, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useCategories, useCategory } from './useCategories'

const server = setupServer()
const category = { id: 12, category_name: 'Books', created_at: '', updated_at: '', products: [] }
const Harness = defineComponent({
  setup() {
    const params = ref({ page: 0, size: 10 })
    const id = ref<number | null>(null)
    return { params, id, list: useCategories(params), detail: useCategory(id) }
  },
  template: `<div>
    <span v-if="list.isLoading.value">loading</span>
    <span v-if="list.isError.value">error</span>
    <span v-if="list.data.value">list: {{ list.data.value.content[0]?.category_name }}</span>
    <span v-if="detail.data.value">detail: {{ detail.data.value.category_name }}</span>
    <button @click="list.refetch()">retry</button><button @click="params.page++">next</button>
    <button @click="id = 12">detail</button>
  </div>`,
})

function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  return render(Harness, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }]] } })
}

describe('category queries', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => server.close())
  beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
  afterEach(() => { cleanup(); server.resetHandlers() })

  it('loads, refetches and requests each reactive page without credentials', async () => {
    let release: (() => void) | undefined
    const pending = new Promise<void>(resolve => { release = resolve })
    const pages: string[] = []
    server.use(http.get('*/api/v1/categories', async ({ request }) => {
      expect(request.headers.get('authorization')).toBeNull()
      pages.push(new URL(request.url).searchParams.get('page') ?? '')
      await pending
      return HttpResponse.json({ data: { content: [category], page: Number(pages.at(-1)), size: 10, totalElements: 11, totalPages: 2 } })
    }))
    const view = setup()
    expect(view.getByText('loading')).toBeTruthy()
    release?.()
    await view.findByText('list: Books')
    expect(view.queryByText('loading')).toBeNull()
    await fireEvent.click(view.getByText('retry'))
    await waitFor(() => expect(pages).toEqual(['0', '0']))
    await fireEvent.click(view.getByText('next'))
    await waitFor(() => expect(pages).toEqual(['0', '0', '1']))
  })

  it('exposes an error and recovers when refetched', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/categories', () => ++calls === 1
      ? HttpResponse.json({}, { status: 500 })
      : HttpResponse.json({ data: { content: [category] } })))
    const view = setup()
    await view.findByText('error')
    await fireEvent.click(view.getByText('retry'))
    await view.findByText('list: Books')
    expect(calls).toBe(2)
  })

  it('does not request detail for a null ID but fetches after selection', async () => {
    let calls = 0
    server.use(
      http.get('*/api/v1/categories', () => HttpResponse.json({ data: { content: [] } })),
      http.get('*/api/v1/categories/12', () => { calls++; return HttpResponse.json({ data: category }) }),
    )
    const view = setup()
    await view.findByText('list:')
    expect(calls).toBe(0)
    await fireEvent.click(view.getByText('detail'))
    await view.findByText('detail: Books')
    expect(calls).toBe(1)
  })
})
