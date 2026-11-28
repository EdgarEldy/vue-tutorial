import { api } from '@/plugins/axios'
import type { ApiResponse } from '@/types/api'
import type { CartItemRequest, CartItemUpdateRequest, CartResponse } from './types'

/**
 * Loads the current account's cart without discarding existing items.
 * @returns The cart and its server-computed total.
 */
export async function getCart(): Promise<CartResponse> {
  const response = await api.get<ApiResponse<CartResponse>>('/cart')
  return response.data.data
}

/**
 * Adds an item to the current account's cart.
 * @param request - Product identifier and positive quantity.
 * @returns The updated cart returned by the server.
 */
export async function addItem(request: CartItemRequest): Promise<CartResponse> {
  const response = await api.post<ApiResponse<CartResponse>>('/cart/items', request)
  return response.data.data
}

/**
 * Changes a cart item's quantity.
 * @param id - Cart item identifier, not product identifier.
 * @param request - The replacement quantity.
 * @returns The updated cart.
 */
export async function updateItem(id: number, request: CartItemUpdateRequest): Promise<CartResponse> {
  const response = await api.patch<ApiResponse<CartResponse>>(`/cart/items/${id}`, request)
  return response.data.data
}

/**
 * Removes a single item without clearing the rest of the cart.
 * @param id - Cart item identifier.
 * @returns The updated cart.
 */
export async function removeItem(id: number): Promise<CartResponse> {
  const response = await api.delete<ApiResponse<CartResponse>>(`/cart/items/${id}`)
  return response.data.data
}

/**
 * Explicitly clears the current cart.
 * @returns The empty cart as returned by the server.
 */
export async function clearCart(): Promise<CartResponse> {
  const response = await api.delete<ApiResponse<CartResponse>>('/cart')
  return response.data.data
}
