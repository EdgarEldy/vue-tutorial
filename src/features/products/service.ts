import { api, publicApi } from '@/plugins/axios'
import type { ApiResponse, PageResponse } from '@/types/api'
import type { ProductParams, ProductRequest, ProductResponse } from './types'

/**
 * Loads a public product page while omitting absent or empty optional filters.
 * @param params - Zero-based pagination, sorting and optional filters.
 * @returns The unwrapped product page.
 */
export async function getAll(params: ProductParams): Promise<PageResponse<ProductResponse>> {
  const { page, size, categoryId, minPrice, maxPrice } = params
  const sort = params.sort?.trim()
  const productName = params.productName?.trim()
  // Optional numeric filters are sent only when positive and finite, never as empty or zero.
  const response = await publicApi.get<ApiResponse<PageResponse<ProductResponse>>>('/products', {
    params: {
      page,
      size,
      ...(sort ? { sort } : {}),
      ...(categoryId != null && Number.isInteger(categoryId) && categoryId > 0 ? { categoryId } : {}),
      ...(productName ? { productName } : {}),
      ...(minPrice != null && Number.isFinite(minPrice) && minPrice > 0 ? { minPrice } : {}),
      ...(maxPrice != null && Number.isFinite(maxPrice) && maxPrice > 0 ? { maxPrice } : {}),
    },
  })
  return response.data.data
}

/**
 * Reads a public product detail without attaching an authentication token.
 * @param id - Product identifier.
 * @returns The unwrapped product and its image metadata.
 */
export async function getById(id: number): Promise<ProductResponse> {
  const response = await publicApi.get<ApiResponse<ProductResponse>>(`/products/${id}`)
  return response.data.data
}

/**
 * Creates a product through the authenticated administration client.
 * @param request - Product fields accepted by the API.
 * @returns The unwrapped created product.
 */
export async function create(request: ProductRequest): Promise<ProductResponse> {
  const response = await api.post<ApiResponse<ProductResponse>>('/products', request)
  return response.data.data
}

/**
 * Replaces a product and lets the caller handle a concurrent modification.
 * @param id - Product identifier.
 * @param request - Replacement product fields.
 * @returns The unwrapped updated product.
 */
export async function update(id: number, request: ProductRequest): Promise<ProductResponse> {
  const response = await api.put<ApiResponse<ProductResponse>>(`/products/${id}`, request)
  return response.data.data
}

/**
 * Deletes a product only when the server accepts the authenticated request.
 * @param id - Product identifier.
 * @returns A promise that resolves after deletion.
 */
async function deleteProduct(id: number): Promise<void> {
  await api.delete(`/products/${id}`)
}

export { deleteProduct as delete }
