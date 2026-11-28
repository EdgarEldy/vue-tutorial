import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { useAuthStore } from '@/stores/auth'
import * as products from './service'

const product = {
  id: 7, product_name: 'Coffee', unit_price: 12.5, description: 'Beans',
  active: true, category_id: 3, category_name: 'Food', images: [],
}
const request = { category_id: 3, product_name: 'Coffee', unit_price: 12.5, description: 'Beans' }
const page = { content: [product], page: 1, size: 10, totalElements: 1, totalPages: 1 }
const envelope = (data: unknown) => ({ success: true, message: 'OK', data, timestamp: '2026-01-01T00:00:00Z' })
const server = setupServer()
const token = `x.${btoa(JSON.stringify({ sub: 'admin', jti: '1', roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
  expect(useAuthStore().setToken(token)).toBe(true)
})

describe('product API', () => {
  it('sends filters and pagination without credentials and unwraps the page', async () => {
    let url = new URL('http://localhost')
    let authorization: string | null = 'unset'
    server.use(http.get('*/api/v1/products', ({ request: req }) => {
      url = new URL(req.url)
      authorization = req.headers.get('authorization')
      return HttpResponse.json(envelope(page))
    }))
    await expect(products.getAll({
      page: 1, size: 10, sort: 'productName,asc', categoryId: 3,
      productName: ' Coffee ', minPrice: 1, maxPrice: 20,
    })).resolves.toEqual(page)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      page: '1', size: '10', sort: 'productName,asc', categoryId: '3',
      productName: 'Coffee', minPrice: '1', maxPrice: '20',
    })
    expect(authorization).toBeNull()
  })

  it('omits empty and invalid optional filters while preserving page zero', async () => {
    let url = new URL('http://localhost')
    server.use(http.get('*/api/v1/products', ({ request: req }) => {
      url = new URL(req.url)
      return HttpResponse.json(envelope(page))
    }))
    await products.getAll({ page: 0, size: 10, sort: ' ', productName: ' ', categoryId: 0, minPrice: 0, maxPrice: NaN })
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: '0', size: '10' })
  })

  it('reads a public product by id and maps missing products', async () => {
    server.use(http.get('*/api/v1/products/:id', ({ request: req, params }) => {
      expect(req.headers.get('authorization')).toBeNull()
      return params.id === '7'
        ? HttpResponse.json(envelope(product))
        : HttpResponse.json({ detail: 'Missing product' }, { status: 404 })
    }))
    await expect(products.getById(7)).resolves.toEqual(product)
    await expect(products.getById(99)).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404 })
  })

  it('creates and updates with bearer credentials, exact body and unwrapped response', async () => {
    const calls: string[] = []
    server.use(
      http.post('*/api/v1/products', async ({ request: req }) => {
        expect(req.headers.get('authorization')).toBe(`Bearer ${token}`)
        expect(await req.json()).toEqual(request)
        calls.push('POST')
        return HttpResponse.json(envelope(product))
      }),
      http.put('*/api/v1/products/:id', async ({ request: req, params }) => {
        expect(params.id).toBe('7')
        expect(req.headers.get('authorization')).toBe(`Bearer ${token}`)
        expect(await req.json()).toEqual(request)
        calls.push('PUT')
        return HttpResponse.json(envelope(product))
      }),
    )
    await expect(products.create(request)).resolves.toEqual(product)
    await expect(products.update(7, request)).resolves.toEqual(product)
    expect(calls).toEqual(['POST', 'PUT'])
  })

  it('propagates category 404 on creation and conflict 409 on update', async () => {
    server.use(
      http.post('*/api/v1/products', () => HttpResponse.json({ detail: 'Category missing' }, { status: 404 })),
      http.put('*/api/v1/products/:id', () => HttpResponse.json({ detail: 'Changed elsewhere' }, { status: 409 })),
    )
    await expect(products.create(request)).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404 })
    await expect(products.update(7, request)).rejects.toMatchObject({ kind: 'CONFLICT', status: 409, message: 'Changed elsewhere' })
  })

  it('deletes the requested product and propagates a missing product', async () => {
    server.use(http.delete('*/api/v1/products/:id', ({ request: req, params }) => {
      expect(req.headers.get('authorization')).toBe(`Bearer ${token}`)
      return params.id === '7'
        ? new HttpResponse(null, { status: 204 })
        : HttpResponse.json({ detail: 'Missing product' }, { status: 404 })
    }))
    await expect(products.delete(7)).resolves.toBeUndefined()
    await expect(products.delete(99)).rejects.toMatchObject({ kind: 'NOT_FOUND', status: 404 })
  })
})
