import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as permissionsService from '../service'
import type { PermissionParams } from '../types'

/**
 * Loads a permission page in an admin-session-specific cache.
 * @param params - Reactive zero-based pagination and sorting parameters.
 * @returns A reactive query with data, loading, error and refetch state.
 */
export function usePermissions(params: Ref<PermissionParams>) {
  const auth = useAuthStore()
  // A snapshot in the query key keeps each page and request associated with its session.
  const queryKey = computed(() => ['permissions', auth.claims?.jti ?? null, 'list', { ...params.value }] as const)
  return useQuery({
    queryKey,
    queryFn: ({ queryKey: key }) => permissionsService.getAll(key[3]),
    enabled: computed(() => auth.isAuthenticated && auth.isAdmin),
  })
}
