/** Reuses the permission response nested in the authentication and role models. */
export type { PermissionResponse } from '@/features/auth/types'

/** Resource and action required to create a permission. */
export interface PermissionRequest {
  resource: string
  action: string
}

/** Zero-based pagination and optional server-side sorting for permissions. */
export interface PermissionParams {
  page?: number
  size?: number
  sort?: string
}
