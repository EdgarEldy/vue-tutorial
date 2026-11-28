import { computed } from 'vue'
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as cartService from '../cart.service'
import type { CartResponse } from '../types'

/**
 * Loads the current cart in a cache entry scoped to the authenticated session.
 * @returns Reactive cart data, request state and retry action.
 */
export function useCart(): UseQueryReturnType<CartResponse, Error> {
  const auth = useAuthStore()
  // A reactive session key prevents the previous account's cart becoming placeholder data.
  const queryKey = computed(() => ['cart', auth.claims?.jti ?? null] as const)
  return useQuery({
    queryKey,
    enabled: computed(() => auth.isAuthenticated && Boolean(auth.claims?.jti)),
    queryFn: cartService.getCart,
  })
}
