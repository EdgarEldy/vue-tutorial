import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { useAuthStore } from '@/stores/auth'
import CustomerFormDialog from './CustomerFormDialog.vue'

const request = { first_name: 'Ada', last_name: 'Lovelace', telephone: '+123456789', email: 'ada@example.test', address: 'London' }
const customer = { ...request, id: 7, products: [], total: 0 }
const token = `x.${btoa(JSON.stringify({ sub: 'admin', jti: 'form-session', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const server = setupServer()
let pinia: ReturnType<typeof createPinia>
let client: QueryClient

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token)
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
})
afterEach(() => {
  cleanup()
  client.clear()
  useAuthStore().clearToken()
  server.resetHandlers()
  vi.unstubAllGlobals()
})

describe('customer form API integration', () => {
  it.each(['create', 'update'])('preserves the %s draft and displays an actual 422 response', async (mode) => {
    const calls: { method: string; auth: string | null; body: unknown }[] = []
    const reject = async ({ request: req }: { request: Request }) => {
      calls.push({ method: req.method, auth: req.headers.get('authorization'), body: await req.json() })
      return HttpResponse.json({ message: 'Email already exists' }, { status: 422 })
    }
    server.use(
      http.get('*/api/v1/customers/7', () => HttpResponse.json({ success: true, message: 'OK', data: customer, timestamp: '2026-01-01T00:00:00Z' })),
      http.post('*/api/v1/customers', reject),
      http.put('*/api/v1/customers/7', reject),
    )
    const view = render(CustomerFormDialog, {
      props: { modelValue: true, customer: mode === 'update' ? customer : null },
      global: { plugins: [pinia, createVuetify({ components, directives }), [VueQueryPlugin, { queryClient: client }]] },
    })
    if (mode === 'create') {
      await fireEvent.update(await screen.findByLabelText('First name'), request.first_name)
      await fireEvent.update(screen.getByLabelText('Last name'), request.last_name)
      await fireEvent.update(screen.getByLabelText('Phone'), request.telephone)
      await fireEvent.update(screen.getByLabelText('Email'), request.email)
    }
    await fireEvent.update(await screen.findByLabelText('Address'), 'Draft address')
    await fireEvent.click(screen.getByRole('button', { name: mode === 'create' ? 'Create' : 'Save changes' }))
    expect(await screen.findByText('Email already exists')).toBeTruthy()
    await waitFor(() => expect(calls).toEqual([{
      method: mode === 'create' ? 'POST' : 'PUT',
      auth: `Bearer ${token}`,
      body: { ...request, address: 'Draft address' },
    }]))
    expect((screen.getByLabelText('Address') as HTMLInputElement).value).toBe('Draft address')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })
})
