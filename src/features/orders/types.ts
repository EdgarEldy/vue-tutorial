import type { ProductResponse } from '@/features/products/types'

/** Status values accepted by the order API. */
export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED'

/** Direct replacement payload, used only when editing an order. */
export interface OrderRequest {
  customer_id: number
  product_id: number
  quantity: number
}

/** Status transition sent to the server. */
export interface OrderStatusUpdateRequest {
  status: OrderStatus
}

/** Customer fields embedded in an order response. */
export interface OrderCustomerResponse {
  id: number
  first_name: string
  last_name: string
  telephone: string
  email: string
  address: string
}

/** A server-priced line within an order. */
export interface OrderItemResponse {
  id: number
  product_id: number
  product_name: string
  unit_price: number
  quantity: number
  subtotal: number
}

/** The flat order representation, including its server-computed total. */
export interface OrderResponse {
  id: number
  order_number: string
  status: OrderStatus
  customer: OrderCustomerResponse | null
  product: ProductResponse | null
  quantity: number
  total_amount: number
  items: OrderItemResponse[]
}

/** Product and quantity to add to the current user's cart. */
export interface CartItemRequest {
  product_id: number
  quantity: number
}

/** Replacement quantity for a cart item. */
export interface CartItemUpdateRequest {
  quantity: number
}

/** A server-priced item in the current cart. */
export interface CartItemResponse {
  id: number
  product_id: number
  product_name: string
  unit_price: number
  quantity: number
  subtotal: number
}

/** The authenticated user's current cart and its server-computed total. */
export interface CartResponse {
  id: number
  items: CartItemResponse[]
  total: number
}

/** Standard zero-based pagination accepted by the order list endpoint. */
export interface OrderParams {
  page: number
  size: number
  sort?: string
}
