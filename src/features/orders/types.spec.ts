import { describe, expectTypeOf, it } from 'vitest'
import type { CartItemRequest, CartItemUpdateRequest, CartResponse, OrderParams, OrderRequest, OrderResponse, OrderStatus, OrderStatusUpdateRequest } from './types'

describe('order and cart contract types', () => {
  it('models documented status and request fields', () => {
    expectTypeOf<OrderStatus>().toEqualTypeOf<'PENDING' | 'CONFIRMED' | 'CANCELLED'>()
    expectTypeOf<OrderStatusUpdateRequest>().toEqualTypeOf<{ status: OrderStatus }>()
    expectTypeOf<OrderRequest>().toEqualTypeOf<{ customer_id: number; product_id: number; quantity: number }>()
    expectTypeOf<CartItemRequest>().toEqualTypeOf<{ product_id: number; quantity: number }>()
    expectTypeOf<CartItemUpdateRequest>().toEqualTypeOf<{ quantity: number }>()
    expectTypeOf<OrderParams>().toEqualTypeOf<{ page: number; size: number; sort?: string }>()
  })
  it('distinguishes authoritative order totals from cart estimates', () => {
    expectTypeOf<OrderResponse['total_amount']>().toEqualTypeOf<number>()
    expectTypeOf<CartResponse['total']>().toEqualTypeOf<number>()
    expectTypeOf<OrderResponse['items'][number]['subtotal']>().toEqualTypeOf<number>()
    expectTypeOf<CartResponse['items'][number]['product_id']>().toEqualTypeOf<number>()
  })
})
