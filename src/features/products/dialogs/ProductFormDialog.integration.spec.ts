import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { useAuthStore } from '@/stores/auth'
import ProductFormDialog from './ProductFormDialog.vue'

const product = { id: 7, product_name: 'Old', unit_price: 10, description: '', category_id: 3, category_name: 'Food', active: true, images: [] }
const envelope = (data: unknown) => ({ success: true, message: 'OK', data, timestamp: '2026-01-01T00:00:00Z' })
const server = setupServer()
let client: QueryClient

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
  const token = `x.${btoa(JSON.stringify({ sub: 'admin', jti: '1', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
  expect(useAuthStore().setToken(token)).toBe(true)
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
})
afterEach(() => { cleanup(); client.clear(); server.resetHandlers(); vi.unstubAllGlobals() })

describe('product form with real query cache', () => {
  it.fails('starts a new GET after a conflict even when the initial GET has not completed', async () => {
    let release = (): void => { throw new Error('Initial request was not initialized') }
    const firstRequest = new Promise<void>((resolve) => { release = resolve })
    let reads = 0
    let oldReturned = false
    server.use(
      http.get('*/api/v1/categories', () => HttpResponse.json(envelope({ content: [{ id: 3, category_name: 'Food' }], page: 0, size: 1000, totalElements: 1, totalPages: 1 }))),
      http.get('*/api/v1/products/7', async () => {
        reads++
        if (reads === 1) {
          await firstRequest
          oldReturned = true
          return HttpResponse.json(envelope(product))
        }
        return HttpResponse.json(envelope({ ...product, product_name: 'Latest' }))
      }),
      http.put('*/api/v1/products/7', () => HttpResponse.json({ detail: 'Changed elsewhere' }, { status: 409 })),
    )
    try {
      render(ProductFormDialog, { props: { modelValue: true, product }, global: {
        plugins: [createVuetify({ components, directives }), [VueQueryPlugin, { queryClient: client }]],
      } })
      await waitFor(() => expect(reads).toBe(1))
      await fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
      await fireEvent.click(await screen.findByRole('button', { name: 'Reload' }))
      await waitFor(() => expect(reads).toBe(2), { timeout: 1000 })
      await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Latest'))
      release()
      await waitFor(() => expect(oldReturned).toBe(true))
      await flushPromises()
      expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Latest')
    } finally {
      release()
    }
  })
})
