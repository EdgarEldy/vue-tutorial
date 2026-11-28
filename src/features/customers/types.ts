import type { ProductResponse } from '@/features/products/types'

/** Customer fields accepted by the create and replacement endpoints. */
export interface CustomerRequest {
  first_name: string
  last_name: string
  telephone: string
  email: string
  address: string
}

/** An ordered product line, preserved per order. */
export interface OrderedProductResponse {
  order_id: number
  product_id: number
  product_name: string
  unit_price: number
  quantity: number
  total: number
}

/** Customer details and their server-computed total. */
export interface CustomerResponse extends CustomerRequest {
  id: number
  products: OrderedProductResponse[]
  total: number
}

/** Order representation returned by the customer order history endpoint. */
export interface CustomerOrderResponse {
  id: number
  order_number: string
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED'
  customer: CustomerRequest & { id: number }
  product: ProductResponse
  quantity: number
  total_amount: number
  items: { id: number; product_id: number; product_name: string; unit_price: number; quantity: number; subtotal: number }[]
}

/** Zero-based pagination and optional customer name search. */
export interface CustomerParams {
  page: number
  size: number
  sort?: string
  search?: string
}
