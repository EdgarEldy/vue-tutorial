import { useMutation, useQueryClient, type UseMutationReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as usersService from '../service'
import type { UpdateProfileRequest, UpdateUserRolesRequest, UserResponse } from '../types'

type UserMutation<Result, Variables> = UseMutationReturnType<Result, Error, Variables, { sessionId: string | undefined }>

/** Identifies the user and editable fields for a profile update. */
export interface UserUpdateVariables {
  id: number
  request: UpdateProfileRequest
}

/** Identifies the user and the role differences to send in one PATCH. */
export interface UserRolesVariables {
  id: number
  request: UpdateUserRolesRequest
}

/**
 * Shares session-safe cache invalidation between administrative user mutations.
 * @typeParam Variables - The variables accepted by the service operation.
 * @typeParam Result - The service operation's unwrapped response type.
 * @param mutationFn - The authenticated service operation to run.
 * @returns A mutation whose successful result marks related queries stale.
 */
function useUserMutation<Variables, Result>(mutationFn: (variables: Variables) => Promise<Result>) {
  const auth = useAuthStore()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Capture the session at submission: a late response must not invalidate a replacement session.
    onMutate: () => ({ sessionId: auth.claims?.jti }),
    onSuccess: async (_result, _variables, context) => {
      const sessionId = context?.sessionId
      if (!sessionId || !auth.isAuthenticated || auth.claims?.jti !== sessionId) return
      // Prefix invalidation refreshes every cached page and detail, plus the current profile.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['users', sessionId] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me', sessionId] }),
      ])
    },
  })
}

/**
 * Exposes an administrative profile update without handling UI errors in the service.
 * @returns A mutation accepting the user ID and editable profile fields.
 */
export function useUpdateUserMutation(): UserMutation<UserResponse, UserUpdateVariables> {
  return useUserMutation(({ id, request }: UserUpdateVariables) => usersService.update(id, request))
}

/**
 * Exposes user deletion and refreshes the affected session's cached users on success.
 * @returns A mutation accepting the user ID.
 */
export function useDeleteUserMutation(): UserMutation<void, number> {
  return useUserMutation(usersService.delete)
}

/**
 * Exposes account locking; the server remains authoritative about self-locking.
 * @returns A mutation accepting the user ID.
 */
export function useLockUserMutation(): UserMutation<UserResponse, number> {
  return useUserMutation(usersService.lock)
}

/**
 * Exposes account unlocking and refreshes cached user data after success.
 * @returns A mutation accepting the user ID.
 */
export function useUnlockUserMutation(): UserMutation<UserResponse, number> {
  return useUserMutation(usersService.unlock)
}

/**
 * Exposes role assignment updates without converting the diff into a replacement list.
 * @returns A mutation accepting the user ID and the caller's add/remove diff.
 */
export function useUpdateUserRolesMutation(): UserMutation<UserResponse, UserRolesVariables> {
  return useUserMutation(({ id, request }: UserRolesVariables) => usersService.updateRoles(id, request))
}
