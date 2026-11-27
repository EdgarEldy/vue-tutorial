import { computed, type Ref } from 'vue'
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import type { PageResponse } from '@/types/api'
import * as rolesService from '../service'
import type { RoleParams, RoleResponse } from '../types'

/**
 * Loads paginated roles under the active admin session's cache key.
 * @param params - Reactive zero-based pagination and sorting parameters.
 * @returns A reactive query with data, loading, error and refetch state.
 */
export function useRoles(params: Ref<RoleParams>): UseQueryReturnType<PageResponse<RoleResponse>, Error> {
  const auth = useAuthStore()
  // The key snapshot ties each request to its page and session without storing a token.
  const queryKey = computed(() => ['roles', auth.claims?.jti ?? null, 'list', { ...params.value }] as const)
  return useQuery({
    queryKey,
    queryFn: ({ queryKey: key }) => rolesService.getAll(key[3]),
    // Placeholder data keeps the total stable without sharing it with another session.
    placeholderData: (previous, previousQuery) =>
      auth.claims?.jti && previousQuery?.queryKey[1] === auth.claims.jti ? previous : undefined,
    enabled: computed(() => auth.isAuthenticated && auth.isAdmin),
  })
}
