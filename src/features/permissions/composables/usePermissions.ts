import { computed, type Ref } from 'vue'
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import type { PageResponse } from '@/types/api'
import * as permissionsService from '../service'
import type { PermissionParams, PermissionResponse } from '../types'

/**
 * Loads a permission page in an admin-session-specific cache.
 * @param params - Reactive zero-based pagination and sorting parameters.
 * @returns A reactive query with data, loading, error and refetch state.
 */
export function usePermissions(params: Ref<PermissionParams>): UseQueryReturnType<PageResponse<PermissionResponse>, Error> {
  const auth = useAuthStore()
  // A snapshot in the query key keeps each page and request associated with its session.
  const queryKey = computed(() => ['permissions', auth.claims?.jti ?? null, 'list', { ...params.value }] as const)
  return useQuery({
    queryKey,
    queryFn: ({ queryKey: key }) => permissionsService.getAll(key[3]),
    // Keep the previous total while fetching, but never reuse another session's data.
    placeholderData: (previous, previousQuery) =>
      auth.claims?.jti && previousQuery?.queryKey[1] === auth.claims.jti ? previous : undefined,
    enabled: computed(() => auth.isAuthenticated && auth.isAdmin),
  })
}
