import { describe, expectTypeOf, it } from 'vitest'
import type { ProductImageResponse, ProductParams, ProductRequest, ProductResponse } from './types'

describe('product API types', () => {
  it('requires the contract request fields and models optional filters', () => {
    expectTypeOf<ProductRequest>().toMatchTypeOf<{ category_id: number; product_name: string; unit_price: number; description?: string }>()
    expectTypeOf<ProductRequest>().toHaveProperty('category_id').toEqualTypeOf<number>()
    expectTypeOf<ProductParams>().toHaveProperty('productName').toEqualTypeOf<string | null | undefined>()
    expectTypeOf<ProductParams>().toHaveProperty('minPrice').toEqualTypeOf<number | null | undefined>()
    expectTypeOf<ProductParams>().toHaveProperty('maxPrice').toEqualTypeOf<number | null | undefined>()
  })

  it('preserves product image metadata in detail responses', () => {
    expectTypeOf<ProductResponse>().toHaveProperty('images').toEqualTypeOf<ProductImageResponse[]>()
    expectTypeOf<ProductImageResponse>().toMatchTypeOf<{ image_url: string; alt_text: string; is_primary: boolean; display_order: number }>()
  })
})
