import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as rolesService from '../service'
import type { RoleParams } from '../types'

/**
 * Loads paginated roles under the active admin session's cache key.
 * @param params - Reactive zero-based pagination and sorting parameters.
 * @returns A reactive query with data, loading, error and refetch state.
 */
export function useRoles(params: Ref<RoleParams>) {
  const auth = useAuthStore()
  // The key snapshot ties each request to its page and session without storing a token.
  const queryKey = computed(() => ['roles', auth.claims?.jti ?? null, 'list', { ...params.value }] as const)
  return useQuery({
    queryKey,
    queryFn: ({ queryKey: key }) => rolesService.getAll(key[3]),
    enabled: computed(() => auth.isAuthenticated && auth.isAdmin),
  })
}
