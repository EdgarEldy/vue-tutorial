import { computed } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as authService from '../service'
import type { UpdateProfileRequest } from '../types'

/** Identifies the account update and the fields allowed by the contract. */
export interface ProfileUpdate {
  id: number
  request: UpdateProfileRequest
}

/**
 * Loads account data under a session-specific key without caching the bearer token.
 * @returns The reactive current-user query and its retry state.
 */
export function useProfile() {
  const auth = useAuthStore()
  // The JWT identifier separates cached accounts when a different user signs in.
  const queryKey = computed(() => ['auth', 'me', auth.claims?.jti ?? null])
  return useQuery({
    queryKey,
    queryFn: authService.me,
    enabled: computed(() => auth.isAuthenticated),
  })
}

/**
 * Writes a successful profile response into the same session-specific query cache.
 * @returns The update mutation, including its pending and error state.
 */
export function useUpdateProfileMutation() {
  const auth = useAuthStore()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, request }: ProfileUpdate) => authService.updateProfile(id, request),
    onMutate: () => ({ sessionId: auth.claims?.jti }),
    onSuccess: (user, _variables, context) => {
      // A late response must not overwrite a newer user's profile.
      if (context?.sessionId && context.sessionId === auth.claims?.jti) {
        queryClient.setQueryData(['auth', 'me', context.sessionId], user)
      }
    },
  })
}
