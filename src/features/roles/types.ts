/** Reuses the contract's nested role representation shared with authentication. */
export type { RoleResponse } from '@/features/auth/types'

/** Role name accepted by create and update operations. */
export interface RoleRequest {
  role_name: string
}

/** Permission IDs added or removed in a single role assignment PATCH. */
export interface UpdateRolePermissionsRequest {
  add?: number[]
  remove?: number[]
}

/** Zero-based pagination and optional server-side sorting for roles. */
export interface RoleParams {
  page?: number
  size?: number
  sort?: string
}
