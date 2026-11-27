import { api } from '@/plugins/axios'
import type { ApiResponse, PageResponse } from '@/types/api'
import type { RoleParams, RoleRequest, RoleResponse, UpdateRolePermissionsRequest } from './types'

/**
 * Loads an administrative roles page without sending an empty sort expression.
 * @param params - Zero-based page, size and optional sort expression.
 * @returns The unwrapped page of roles.
 */
export async function getAll(params: RoleParams): Promise<PageResponse<RoleResponse>> {
  const { page, size, sort } = params
  const response = await api.get<ApiResponse<PageResponse<RoleResponse>>>('/roles', {
    params: { page, size, ...(sort ? { sort } : {}) },
  })
  return response.data.data
}

/**
 * Creates a role through the authenticated administration API.
 * @param request - The role name.
 * @returns The unwrapped created role.
 */
export async function create(request: RoleRequest): Promise<RoleResponse> {
  const response = await api.post<ApiResponse<RoleResponse>>('/roles', request)
  return response.data.data
}

/**
 * Updates an existing role without mixing presentation logic into transport.
 * @param id - Role identifier.
 * @param request - The updated role name.
 * @returns The unwrapped updated role.
 */
export async function update(id: number, request: RoleRequest): Promise<RoleResponse> {
  const response = await api.put<ApiResponse<RoleResponse>>(`/roles/${id}`, request)
  return response.data.data
}

/**
 * Deletes a role, leaving assignment conflicts for the caller to display.
 * @param id - Role identifier.
 * @returns A promise that resolves when deletion succeeds.
 */
async function deleteRole(id: number): Promise<void> {
  await api.delete(`/roles/${id}`)
}

export { deleteRole as delete }

/**
 * Applies permission changes together rather than replacing the complete assignment list.
 * @param id - Role identifier.
 * @param request - Nonempty add/remove permission ID diff.
 * @returns The unwrapped updated role.
 */
export async function updatePermissions(id: number, request: UpdateRolePermissionsRequest): Promise<RoleResponse> {
  const response = await api.patch<ApiResponse<RoleResponse>>(`/roles/${id}/permissions`, request)
  return response.data.data
}
