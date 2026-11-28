import { computed, type Ref } from 'vue'
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import type { PageResponse } from '@/types/api'
import * as usersService from '../service'
import type { UserParams, UserResponse } from '../types'

/**
 * Loads a paginated user list under the current admin session's cache key.
 * @param params - Reactive, zero-based pagination and sorting parameters.
 * @returns The reactive list query, including loading, error and refetch state.
 */
export function useUsers(params: Ref<UserParams>): UseQueryReturnType<PageResponse<UserResponse>, Error> {
  const auth = useAuthStore()
  // computed tracks both session changes and pagination edits without exposing the token in the cache.
  const queryKey = computed(() => ['users', auth.claims?.jti ?? null, 'list', { ...params.value }] as const)
  return useQuery({
    queryKey,
    // Read the key snapshot so a request always matches the page stored under that key.
    queryFn: ({ queryKey: key }) => usersService.getAll(key[3]),
    // Keep pagination metadata while loading the next page, but never across sessions.
    placeholderData: (previous, previousQuery) =>
      auth.claims?.jti && previousQuery?.queryKey[1] === auth.claims.jti ? previous : undefined,
    enabled: computed(() => auth.isAuthenticated && auth.isAdmin),
  })
}

/**
 * Loads user detail only when an admin session and a selected user are available.
 * @param id - Reactive user identifier, or null until a user is selected.
 * @returns The reactive detail query, including loading, error and refetch state.
 */
export function useUser(id: Ref<number | null>): UseQueryReturnType<UserResponse, Error> {
  const auth = useAuthStore()
  // Distinct session and user IDs prevent one account's cached detail from appearing in another.
  const queryKey = computed(() => ['users', auth.claims?.jti ?? null, 'detail', id.value] as const)
  return useQuery({
    queryKey,
    queryFn: ({ queryKey: key }) => {
      if (key[3] === null) throw new Error('A user ID is required')
      return usersService.getById(key[3])
    },
    enabled: computed(() => auth.isAuthenticated && auth.isAdmin && id.value !== null),
  })
}
