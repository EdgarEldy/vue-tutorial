import { describe, expectTypeOf, it } from 'vitest'
import type { CategoryParams, CategoryRequest, CategoryResponse, ProductImageResponse, ProductResponse } from './types'

describe('category contract types', () => {
  it('uses the documented request, paging and nested response fields', () => {
    expectTypeOf<CategoryRequest>().toEqualTypeOf<{ category_name: string }>()
    expectTypeOf<CategoryParams>().toEqualTypeOf<{ page: number; size: number; sort?: string }>()
    expectTypeOf<CategoryResponse['products']>().toEqualTypeOf<ProductResponse[]>()
    expectTypeOf<ProductResponse['images']>().toEqualTypeOf<ProductImageResponse[]>()
    expectTypeOf<CategoryResponse['id']>().toEqualTypeOf<number>()
    expectTypeOf<CategoryResponse['created_at']>().toEqualTypeOf<string>()
    expectTypeOf<ProductResponse['unit_price']>().toEqualTypeOf<number>()
  })
})
