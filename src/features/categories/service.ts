import { api, publicApi } from '@/plugins/axios'
import type { ApiResponse, PageResponse } from '@/types/api'
import type { CategoryParams, CategoryRequest, CategoryResponse } from './types'

/**
 * Reads a public category page without attaching a session token.
 * @param params - Zero-based page, size and optional sort.
 * @returns The unwrapped category page.
 */
export async function getAll(params: CategoryParams): Promise<PageResponse<CategoryResponse>> {
  const { page, size, sort } = params
  const response = await publicApi.get<ApiResponse<PageResponse<CategoryResponse>>>('/categories', {
    params: { page, size, ...(sort ? { sort } : {}) },
  })
  return response.data.data
}

/**
 * Reads the public detail representation, including its products.
 * @param id - Category identifier.
 * @returns The unwrapped category.
 */
export async function getById(id: number): Promise<CategoryResponse> {
  const response = await publicApi.get<ApiResponse<CategoryResponse>>(`/categories/${id}`)
  return response.data.data
}

/**
 * Creates a category through the authenticated administration client.
 * @param request - Category name.
 * @returns The unwrapped created category.
 */
export async function create(request: CategoryRequest): Promise<CategoryResponse> {
  const response = await api.post<ApiResponse<CategoryResponse>>('/categories', request)
  return response.data.data
}

/**
 * Updates a category through the authenticated administration client.
 * @param id - Category identifier.
 * @param request - Updated category name.
 * @returns The unwrapped updated category.
 */
export async function update(id: number, request: CategoryRequest): Promise<CategoryResponse> {
  const response = await api.put<ApiResponse<CategoryResponse>>(`/categories/${id}`, request)
  return response.data.data
}

/**
 * Deletes a category while allowing the caller to handle business-rule errors.
 * @param id - Category identifier.
 * @returns A promise that resolves after deletion.
 */
async function deleteCategory(id: number): Promise<void> {
  await api.delete(`/categories/${id}`)
}

export { deleteCategory as delete }
