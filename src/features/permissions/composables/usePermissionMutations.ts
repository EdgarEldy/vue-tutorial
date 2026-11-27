import { useMutation, useQueryClient, type UseMutationReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as permissionsService from '../service'
import type { PermissionRequest, PermissionResponse } from '../types'

type PermissionMutation<Result, Variables> = UseMutationReturnType<Result, Error, Variables, { sessionId: string | undefined }>

/**
 * Shares session-safe cache invalidation for permission operations.
 * @typeParam Variables - Variables accepted by the service operation.
 * @typeParam Result - Unwrapped service result.
 * @param mutationFn - Authenticated permission service operation.
 * @returns A mutation that refreshes related caches after success.
 */
function usePermissionMutation<Variables, Result>(mutationFn: (variables: Variables) => Promise<Result>) {
  const auth = useAuthStore()
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    // A late response cannot invalidate another account's cached administration data.
    onMutate: () => ({ sessionId: auth.claims?.jti }),
    onSuccess: async (_result, _variables, context) => {
      const sessionId = context?.sessionId
      if (!sessionId || !auth.isAuthenticated || auth.claims?.jti !== sessionId) return
      await Promise.all([
        client.invalidateQueries({ queryKey: ['permissions', sessionId] }),
        client.invalidateQueries({ queryKey: ['roles', sessionId] }),
        client.invalidateQueries({ queryKey: ['users', sessionId] }),
        client.invalidateQueries({ queryKey: ['auth', 'me', sessionId] }),
      ])
    },
  })
}

/**
 * Creates a permission and refreshes the current session's related caches.
 * @returns A mutation accepting the permission request.
 */
export function useCreatePermissionMutation(): PermissionMutation<PermissionResponse, PermissionRequest> {
  return usePermissionMutation(permissionsService.create)
}

/**
 * Deletes a permission while preserving assignment conflicts for the caller.
 * @returns A mutation accepting the permission identifier.
 */
export function useDeletePermissionMutation(): PermissionMutation<void, number> {
  return usePermissionMutation(permissionsService.delete)
}
