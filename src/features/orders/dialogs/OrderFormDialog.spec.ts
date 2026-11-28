import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { useAuthStore } from '@/stores/auth'
import type { CartResponse, OrderResponse } from '../types'
import OrderFormDialog from './OrderFormDialog.vue'

const product = { id: 3, product_name: 'Book', unit_price: 10, description: '', category_id: 1, category_name: 'Books', active: true, images: [] }
const customer = { id: 2, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test', telephone: '123', address: 'London' }
const order = { id: 7, order_number: 'ORD-7', status: 'PENDING' as const, customer, product, quantity: 2, total_amount: 37, items: [] }
const emptyCart = { id: 1, items: [], total: 0 }
const fullCart = { id: 1, items: [{ id: 9, product_id: 3, product_name: 'Book', unit_price: 10, quantity: 2, subtotal: 20 }], total: 20 }
const page = (item: unknown) => ({ content: [item], page: 0, size: 1000, totalElements: 1, totalPages: 1 })
const envelope = (data: unknown) => ({ success: true, message: 'OK', data, timestamp: '2026-01-01T00:00:00Z' })
const token = (roles: string[], jti = 'one') => `x.${btoa(JSON.stringify({ sub: 'user', jti, roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
const server = setupServer()
let client: QueryClient
let pinia: ReturnType<typeof createPinia>
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(['ADMIN']))
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  server.use(
    http.get('*/api/v1/products', ({ request }) => {
      expect(new URL(request.url).searchParams.get('size')).toBe('1000')
      return HttpResponse.json(envelope(page(product)))
    }),
    http.get('*/api/v1/customers', ({ request }) => {
      expect(new URL(request.url).searchParams.get('size')).toBe('1000')
      return HttpResponse.json(envelope(page(customer)))
    }),
    http.get('*/api/v1/orders/7', () => HttpResponse.json(envelope(order))),
    http.get('*/api/v1/cart', () => HttpResponse.json(envelope(emptyCart))),
  )
})
afterEach(() => { cleanup(); client.clear(); useAuthStore().clearToken(); server.resetHandlers(); vi.unstubAllGlobals() })
function mount(existing: OrderResponse | null = null) {
  return render(OrderFormDialog, { props: { modelValue: true, order: existing }, global: {
    plugins: [pinia, createVuetify({ components, directives }), [VueQueryPlugin, { queryClient: client }]],
  } })
}

describe('order form API flow', () => {
  it('adds to cart before bodyless checkout and displays the authoritative server total', async () => {
    const calls: unknown[] = []
    let current: CartResponse = emptyCart
    server.use(
      http.get('*/api/v1/cart', () => HttpResponse.json(envelope(current))),
      http.post('*/api/v1/cart/items', async ({ request }) => {
        calls.push(['add', await request.json()])
        current = fullCart
        return HttpResponse.json(envelope(fullCart))
      }),
      http.post('*/api/v1/orders', async ({ request }) => {
        calls.push(['checkout', await request.text()])
        return HttpResponse.json(envelope(order))
      }),
    )
    mount()
    await screen.findByText('Your cart is empty.')
    await waitFor(() => expect((screen.getByLabelText('Product') as HTMLInputElement).disabled).toBe(false))
    await fireEvent.mouseDown(screen.getByLabelText('Product'))
    await fireEvent.click(await screen.findByText('Book'))
    await fireEvent.update(screen.getByLabelText('Quantity'), '2')
    await fireEvent.click(screen.getByRole('button', { name: 'Add to cart' }))
    await screen.findByText('Estimated total: $20.00')
    await waitFor(() => expect((screen.getByRole('button', { name: 'Checkout' }) as HTMLButtonElement).disabled).toBe(false))
    await fireEvent.click(screen.getByRole('button', { name: 'Checkout' }))
    await screen.findByText('Order ORD-7 saved. Total: $37.00')
    expect(calls).toEqual([['add', { product_id: 3, quantity: 2 }], ['checkout', '']])
  })

  it('edits prefilled data directly without accessing the cart', async () => {
    const calls: unknown[] = []
    server.use(
      http.get('*/api/v1/cart', () => { calls.push('cart'); return HttpResponse.json(envelope(emptyCart)) }),
      http.put('*/api/v1/orders/7', async ({ request }) => { calls.push(await request.json()); return HttpResponse.json(envelope(order)) }),
    )
    mount(order)
    await waitFor(() => expect((screen.getByLabelText('Product') as HTMLInputElement).disabled).toBe(false))
    expect((screen.getByLabelText('Quantity') as HTMLInputElement).value).toBe('2')
    await waitFor(() => expect((screen.getByLabelText('Customer') as HTMLInputElement).disabled).toBe(false))
    await fireEvent.update(screen.getByLabelText('Quantity'), '4')
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Order ORD-7 saved. Total: $37.00')
    expect(calls).toEqual([{ customer_id: 2, product_id: 3, quantity: 4 }])
  })

  it('loads every selector page and edits an order with missing associations', async () => {
    const laterProduct = { ...product, id: 1003, product_name: 'Later product' }
    const laterCustomer = { ...customer, id: 1002, first_name: 'Later', last_name: 'Customer' }
    const requested: string[] = []
    let update: unknown
    server.use(
      http.get('*/api/v1/products', ({ request }) => {
        const index = Number(new URL(request.url).searchParams.get('page'))
        requested.push(`products:${index}`)
        return HttpResponse.json(envelope({ ...page(index === 0 ? product : laterProduct), page: index, totalPages: 2, totalElements: 2 }))
      }),
      http.get('*/api/v1/customers', ({ request }) => {
        const index = Number(new URL(request.url).searchParams.get('page'))
        requested.push(`customers:${index}`)
        return HttpResponse.json(envelope({ ...page(index === 0 ? customer : laterCustomer), page: index, totalPages: 2, totalElements: 2 }))
      }),
      http.put('*/api/v1/orders/7', async ({ request }) => {
        update = await request.json()
        return HttpResponse.json(envelope(order))
      }),
    )
    mount({ ...order, customer: null, product: null })
    await waitFor(() => expect((screen.getByLabelText('Customer') as HTMLInputElement).disabled).toBe(false))
    await waitFor(() => expect((screen.getByLabelText('Product') as HTMLInputElement).disabled).toBe(false))
    await fireEvent.mouseDown(screen.getByLabelText('Customer'))
    await fireEvent.click(await screen.findByText('Later Customer'))
    await fireEvent.mouseDown(screen.getByLabelText('Product'))
    await fireEvent.click(await screen.findByText('Later product'))
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Order ORD-7 saved. Total: $37.00')
    expect(update).toEqual({ customer_id: 1002, product_id: 1003, quantity: 2 })
    expect(requested).toEqual(expect.arrayContaining(['customers:0', 'customers:1', 'products:0', 'products:1']))
  })

  it.each([
    ['products', 'products', product],
    ['customers', 'customers', customer],
  ])('shows a later %s page failure and retries all pages', async (_label, resource, item) => {
    let fail = true
    const pages: number[] = []
    server.use(http.get(`*/api/v1/${resource}`, ({ request }) => {
      const index = Number(new URL(request.url).searchParams.get('page'))
      pages.push(index)
      if (index === 1 && fail) return HttpResponse.json({ detail: 'Unavailable' }, { status: 500 })
      return HttpResponse.json(envelope({ ...page(item), page: index, totalPages: 2, totalElements: 2 }))
    }))
    mount(order)
    await screen.findByText(`Unable to load ${resource}.`)
    expect((screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled).toBe(true)
    fail = false
    await fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByText(`Unable to load ${resource}.`)).toBeNull())
    await waitFor(() => expect((screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled).toBe(false))
    expect(pages).toEqual([0, 1, 0, 1])
  })

  it('does not continue customer pagination with a replacement session', async () => {
    const original = useAuthStore().token
    const requests: { authorization: string | null; page: number }[] = []
    let release = () => {}
    const blocked = new Promise<void>((resolve) => { release = resolve })
    server.use(http.get('*/api/v1/customers', async ({ request }) => {
      const authorization = request.headers.get('authorization')
      const index = Number(new URL(request.url).searchParams.get('page'))
      requests.push({ authorization, page: index })
      if (authorization === `Bearer ${original}` && index === 0) await blocked
      return HttpResponse.json(envelope({ ...page(customer), page: index, totalPages: 2, totalElements: 2 }))
    }))
    try {
      mount(order)
      await waitFor(() => expect(requests).toContainEqual({ authorization: `Bearer ${original}`, page: 0 }))
      useAuthStore().setToken(token(['ADMIN'], 'two'))
      release()
      await waitFor(() => expect(client.getQueryState(['customers', 'one', 'order-form-options'])?.status).toBe('error'))
      await waitFor(() => expect((screen.getByLabelText('Customer') as HTMLInputElement).disabled).toBe(false))
      expect(requests).not.toContainEqual({ authorization: `Bearer ${original}`, page: 1 })
      expect(requests).toContainEqual({ authorization: `Bearer ${useAuthStore().token}`, page: 1 })
    } finally { release() }
  })

  it.each(['0', '-1', '1.5'])('rejects invalid quantity %s without sending an update', async (quantity) => {
    let calls = 0
    server.use(http.put('*/api/v1/orders/7', () => { calls++; return HttpResponse.json(envelope(order)) }))
    mount(order)
    await waitFor(() => expect((screen.getByLabelText('Product') as HTMLInputElement).disabled).toBe(false))
    await fireEvent.update(screen.getByLabelText('Quantity'), quantity)
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Enter a positive whole number')
    expect(calls).toBe(0)
  })

  it.each([
    [400, { detail: 'Invalid', fieldErrors: { quantity: 'Quantity rejected' } }, 'Quantity rejected'],
    [422, { detail: 'Cannot update order' }, 'Cannot update order'],
  ])('keeps the edit dialog open on %s and shows backend feedback', async (status, body, text) => {
    server.use(http.put('*/api/v1/orders/7', () => HttpResponse.json(body, { status })))
    const view = mount(order)
    await waitFor(() => expect((screen.getByLabelText('Product') as HTMLInputElement).disabled).toBe(false))
    await waitFor(() => expect((screen.getByLabelText('Customer') as HTMLInputElement).disabled).toBe(false))
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText(text)
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('reloads the order draft after an edit conflict', async () => {
    let reads = 0
    server.use(
      http.get('*/api/v1/orders/7', () => {
        reads++
        return HttpResponse.json(envelope({ ...order, quantity: reads > 1 ? 5 : 2 }))
      }),
      http.put('*/api/v1/orders/7', () => HttpResponse.json({ detail: 'Order changed' }, { status: 409 })),
    )
    const view = mount(order)
    await waitFor(() => expect(reads).toBe(1))
    await waitFor(() => expect((screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled).toBe(false))
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Order changed')
    expect(view.emitted('update:modelValue')).toBeUndefined()
    await fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect((screen.getByLabelText('Quantity') as HTMLInputElement).value).toBe('5'))
    expect(screen.queryByText('Order changed')).toBeNull()
  })

  it('shows pending state and ignores a late result after the session changes', async () => {
    let release!: () => void
    let dispatched = false
    let returned = false
    const pending = new Promise<void>((done) => { release = done })
    server.use(http.put('*/api/v1/orders/7', async () => {
      dispatched = true
      await pending
      returned = true
      return HttpResponse.json(envelope(order))
    }))
    try {
      mount(order)
      await waitFor(() => expect((screen.getByLabelText('Product') as HTMLInputElement).disabled).toBe(false))
      await waitFor(() => expect((screen.getByLabelText('Customer') as HTMLInputElement).disabled).toBe(false))
      const save = screen.getByRole('button', { name: 'Save changes' })
      await fireEvent.click(save)
      await waitFor(() => expect(dispatched).toBe(true))
      expect(save.classList.contains('v-btn--loading')).toBe(true)
      useAuthStore().setToken(token(['ADMIN'], 'two'))
      release()
      await waitFor(() => expect(returned).toBe(true))
      await waitFor(() => expect(client.getMutationCache().getAll().some((mutation) => mutation.state.status === 'success')).toBe(true))
      await waitFor(() => expect((screen.getByLabelText('Quantity') as HTMLInputElement).value).toBe('2'))
      expect(screen.queryByText('Order ORD-7 saved. Total: $37.00')).toBeNull()
    } finally { release() }
  })
})
