import { useMutation, useQueryClient, type UseMutationReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as rolesService from '../service'
import type { RoleRequest, RoleResponse, UpdateRolePermissionsRequest } from '../types'

type RoleMutation<Result, Variables> = UseMutationReturnType<Result, Error, Variables, { sessionId: string | undefined }>

/** Identifies the role and name to update. */
export interface RoleUpdateVariables {
  id: number
  request: RoleRequest
}

/** Identifies the role and permission changes to apply together. */
export interface RolePermissionsVariables {
  id: number
  request: UpdateRolePermissionsRequest
}

/**
 * Invalidates role and user caches only for the session that submitted the mutation.
 * @typeParam Variables - Variables accepted by the service operation.
 * @typeParam Result - Unwrapped service result.
 * @param mutationFn - Authenticated role service operation.
 * @returns A mutation with session-safe invalidation.
 */
function useRoleMutation<Variables, Result>(mutationFn: (variables: Variables) => Promise<Result>) {
  const auth = useAuthStore()
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    // Capture the session before the network request can outlive it.
    onMutate: () => ({ sessionId: auth.claims?.jti }),
    onSuccess: async (_result, _variables, context) => {
      const sessionId = context?.sessionId
      if (!sessionId || !auth.isAuthenticated || auth.claims?.jti !== sessionId) return
      await Promise.all([
        client.invalidateQueries({ queryKey: ['roles', sessionId] }),
        client.invalidateQueries({ queryKey: ['users', sessionId] }),
        client.invalidateQueries({ queryKey: ['auth', 'me', sessionId] }),
      ])
    },
  })
}

/**
 * Creates a role and refreshes the current session's related caches.
 * @returns A mutation accepting the role request.
 */
export function useCreateRoleMutation(): RoleMutation<RoleResponse, RoleRequest> {
  return useRoleMutation(rolesService.create)
}

/**
 * Updates a role without embedding UI behavior in the service.
 * @returns A mutation accepting the role identifier and request.
 */
export function useUpdateRoleMutation(): RoleMutation<RoleResponse, RoleUpdateVariables> {
  return useRoleMutation(({ id, request }: RoleUpdateVariables) => rolesService.update(id, request))
}

/**
 * Deletes a role, preserving server rejections for the dialog.
 * @returns A mutation accepting the role identifier.
 */
export function useDeleteRoleMutation(): RoleMutation<void, number> {
  return useRoleMutation(rolesService.delete)
}

/**
 * Applies permission changes using the caller's diff.
 * @returns A mutation accepting the role identifier and permission diff.
 */
export function useUpdateRolePermissionsMutation(): RoleMutation<RoleResponse, RolePermissionsVariables> {
  return useRoleMutation(({ id, request }: RolePermissionsVariables) => rolesService.updatePermissions(id, request))
}
