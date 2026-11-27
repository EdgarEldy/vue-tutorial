import { api } from '@/plugins/axios'
import type { ApiResponse, PageResponse } from '@/types/api'
import type { PermissionParams, PermissionRequest, PermissionResponse } from './types'

/**
 * Loads a page of permissions without transmitting an empty sort filter.
 * @param params - Zero-based page, size and optional sort expression.
 * @returns The unwrapped permission page.
 */
export async function getAll(params: PermissionParams): Promise<PageResponse<PermissionResponse>> {
  const { page, size, sort } = params
  const response = await api.get<ApiResponse<PageResponse<PermissionResponse>>>('/permissions', {
    params: { page, size, ...(sort ? { sort } : {}) },
  })
  return response.data.data
}

/**
 * Creates a permission with the documented resource and action fields.
 * @param request - The permission to create.
 * @returns The unwrapped created permission.
 */
export async function create(request: PermissionRequest): Promise<PermissionResponse> {
  const response = await api.post<ApiResponse<PermissionResponse>>('/permissions', request)
  return response.data.data
}

/**
 * Deletes a permission and lets the caller present assignment conflicts.
 * @param id - Permission identifier.
 * @returns A promise that resolves when deletion succeeds.
 */
async function deletePermission(id: number): Promise<void> {
  await api.delete(`/permissions/${id}`)
}

export { deletePermission as delete }
