import { api } from '@/plugins/axios'
import type { ApiResponse, PageResponse } from '@/types/api'
import type { OrderParams, OrderRequest, OrderResponse, OrderStatusUpdateRequest } from './types'

/**
 * Loads the flat authenticated order list using only documented pagination parameters.
 * @param params - Zero-based page, size and optional sort.
 * @returns The unwrapped order page.
 */
export async function getOrders(params: OrderParams): Promise<PageResponse<OrderResponse>> {
  const sort = params.sort?.trim()
  const response = await api.get<ApiResponse<PageResponse<OrderResponse>>>('/orders', {
    params: { page: params.page, size: params.size, ...(sort ? { sort } : {}) },
  })
  return response.data.data
}

/**
 * Loads an order with embedded customer, product and items.
 * @param id - Order identifier.
 * @returns The unwrapped order.
 */
export async function getOrder(id: number): Promise<OrderResponse> {
  const response = await api.get<ApiResponse<OrderResponse>>(`/orders/${id}`)
  return response.data.data
}

/**
 * Checks out the current cart; the endpoint intentionally receives no body.
 * @returns The created order with its authoritative total.
 */
export async function checkout(): Promise<OrderResponse> {
  const response = await api.post<ApiResponse<OrderResponse>>('/orders')
  return response.data.data
}

/**
 * Replaces the editable fields of an existing order without modifying the cart.
 * @param id - Order identifier.
 * @param request - Replacement customer, product and quantity.
 * @returns The updated order with its server-computed total.
 */
export async function updateOrder(id: number, request: OrderRequest): Promise<OrderResponse> {
  const response = await api.put<ApiResponse<OrderResponse>>(`/orders/${id}`, request)
  return response.data.data
}

/**
 * Requests an order status transition.
 * @param id - Order identifier.
 * @param request - The requested status.
 * @returns The updated order.
 */
export async function updateStatus(id: number, request: OrderStatusUpdateRequest): Promise<OrderResponse> {
  const response = await api.patch<ApiResponse<OrderResponse>>(`/orders/${id}/status`, request)
  return response.data.data
}

/**
 * Deletes an order through the authenticated administration endpoint.
 * @param id - Order identifier.
 * @returns A promise that resolves after deletion.
 */
export async function deleteOrder(id: number): Promise<void> {
  await api.delete(`/orders/${id}`)
}
