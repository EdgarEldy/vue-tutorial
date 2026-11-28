import { computed, type Ref } from 'vue'
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import type { PageResponse } from '@/types/api'
import * as service from '../service'
import type { OrderParams, OrderResponse } from '../types'

/**
 * Loads flat order pages with a cache key isolated by session and pagination.
 * @param params - Reactive zero-based pagination and optional server sort.
 * @returns Reactive order page and request state.
 */
export function useOrders(params: Ref<OrderParams>): UseQueryReturnType<PageResponse<OrderResponse>, Error> {
  const auth = useAuthStore()
  // Snapshot parameters in the key so responses stay associated with their request.
  const queryKey = computed(() => ['orders', auth.claims?.jti ?? null, 'list', { ...params.value }] as const)
  return useQuery({
    queryKey,
    enabled: computed(() => auth.isAuthenticated && Boolean(auth.claims?.jti)),
    queryFn: ({ queryKey: key }) => service.getOrders(key[3]),
    placeholderData: (previous, query) =>
      auth.claims?.jti && query?.queryKey[1] === auth.claims.jti ? previous : undefined,
  })
}

/**
 * Loads a single order only for a valid identifier and authenticated session.
 * @param id - Reactive order identifier, or null for an invalid route.
 * @returns Reactive detail and request state.
 */
export function useOrder(id: Ref<number | null>): UseQueryReturnType<OrderResponse, Error> {
  const auth = useAuthStore()
  const queryKey = computed(() => ['orders', auth.claims?.jti ?? null, 'detail', id.value] as const)
  return useQuery({
    queryKey,
    enabled: computed(() => auth.isAuthenticated && Boolean(auth.claims?.jti) &&
      id.value !== null && Number.isInteger(id.value) && id.value > 0),
    queryFn: ({ queryKey: key }) => {
      if (key[3] === null || !Number.isInteger(key[3]) || key[3] <= 0) {
        throw new Error('Invalid order identifier')
      }
      return service.getOrder(key[3])
    },
  })
}
