import { api } from '@/plugins/axios'
import type { ApiResponse, PageResponse } from '@/types/api'
import type { UpdateProfileRequest, UpdateUserRolesRequest, UserParams, UserResponse } from './types'

/**
 * Loads an administrative user page without sending an empty sort filter.
 * @param params - Zero-based page, page size and optional sort expression.
 * @returns The unwrapped page of users.
 */
export async function getAll(params: UserParams): Promise<PageResponse<UserResponse>> {
  const { page, size, sort } = params
  const response = await api.get<ApiResponse<PageResponse<UserResponse>>>('/users', {
    params: { page, size, ...(sort ? { sort } : {}) },
  })
  return response.data.data
}

/**
 * Loads a user's assigned roles and permissions for administrative detail and editing.
 * @param id - The user identifier.
 * @returns The unwrapped user detail.
 */
export async function getById(id: number): Promise<UserResponse> {
  const response = await api.get<ApiResponse<UserResponse>>(`/users/${id}`)
  return response.data.data
}

/**
 * Updates only the profile fields supported by the administrative endpoint.
 * @param id - The user identifier.
 * @param request - The username and/or email to update.
 * @returns The unwrapped updated user.
 */
export async function update(id: number, request: UpdateProfileRequest): Promise<UserResponse> {
  const response = await api.put<ApiResponse<UserResponse>>(`/users/${id}`, request)
  return response.data.data
}

/**
 * Deletes a user through the authenticated client, leaving error handling to the caller.
 * @param id - The user identifier.
 * @returns A promise that resolves when deletion succeeds.
 */
async function deleteUser(id: number): Promise<void> {
  await api.delete(`/users/${id}`)
}

export { deleteUser as delete }

/**
 * Locks a user account; the server rejects an attempt to lock the current account.
 * @param id - The user identifier.
 * @returns The unwrapped locked user.
 */
export async function lock(id: number): Promise<UserResponse> {
  const response = await api.patch<ApiResponse<UserResponse>>(`/users/${id}/lock`)
  return response.data.data
}

/**
 * Unlocks a user account using the dedicated server operation.
 * @param id - The user identifier.
 * @returns The unwrapped unlocked user.
 */
export async function unlock(id: number): Promise<UserResponse> {
  const response = await api.patch<ApiResponse<UserResponse>>(`/users/${id}/unlock`)
  return response.data.data
}

/**
 * Sends the caller's role changes together, not a replacement list of selected roles.
 * @param id - The user identifier.
 * @param request - The nonempty add/remove diff calculated against the initial assignments.
 * @returns The unwrapped user with updated roles.
 */
export async function updateRoles(id: number, request: UpdateUserRolesRequest): Promise<UserResponse> {
  const response = await api.patch<ApiResponse<UserResponse>>(`/users/${id}/roles`, request)
  return response.data.data
}
