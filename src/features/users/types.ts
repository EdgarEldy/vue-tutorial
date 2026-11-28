/**
 * Reuses the account shapes already shared by authentication and user administration,
 * avoiding a dependency on the roles feature before its later branch task.
 */
export type { UserResponse, UpdateProfileRequest } from '@/features/auth/types'

/** Role IDs to add and remove in the single documented user-roles PATCH. */
export interface UpdateUserRolesRequest {
  add?: number[]
  remove?: number[]
}

/** Zero-based pagination and optional server-side sorting for the users endpoint. */
export interface UserParams {
  page?: number
  size?: number
  sort?: string
}
