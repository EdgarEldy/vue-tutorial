import { computed, type Ref } from 'vue'
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import type { PageResponse } from '@/types/api'
import * as service from '../service'
import type { CustomerOrderResponse, CustomerParams, CustomerResponse } from '../types'

/**
 * Loads customer pages in a session-specific cache.
 * @param params - Reactive pagination and name search.
 * @returns The customer query state.
 */
export function useCustomers(params: Ref<CustomerParams>): UseQueryReturnType<PageResponse<CustomerResponse>, Error> {
  const auth = useAuthStore()
  const queryKey = computed(() => ['customers', auth.claims?.jti ?? null, 'list', { ...params.value }] as const)
  return useQuery({
    queryKey,
    enabled: computed(() => auth.isAuthenticated),
    queryFn: ({ queryKey: key }) => service.getAll(key[3]),
    placeholderData: (previous, query) => auth.claims?.jti && query?.queryKey[1] === auth.claims.jti ? previous : undefined,
  })
}

/**
 * Loads an authenticated customer's details.
 * @param id - Reactive customer identifier or null.
 * @returns The customer detail query state.
 */
export function useCustomer(id: Ref<number | null>): UseQueryReturnType<CustomerResponse, Error> {
  const auth = useAuthStore()
  const queryKey = computed(() => ['customers', auth.claims?.jti ?? null, 'detail', id.value] as const)
  return useQuery({
    queryKey,
    enabled: computed(() => auth.isAuthenticated && id.value !== null),
    queryFn: ({ queryKey: key }) => {
      if (key[3] === null) throw new Error('A customer ID is required')
      return service.getById(key[3])
    },
  })
}

/**
 * Loads a page of orders for an authenticated customer.
 * @param id - Reactive customer identifier or null.
 * @param params - Reactive zero-based pagination parameters.
 * @returns The order history query state.
 */
export function useCustomerOrders(id: Ref<number | null>, params: Ref<Omit<CustomerParams, 'search'>>): UseQueryReturnType<PageResponse<CustomerOrderResponse>, Error> {
  const auth = useAuthStore()
  const queryKey = computed(() => ['customers', auth.claims?.jti ?? null, 'orders', id.value, { ...params.value }] as const)
  return useQuery({
    queryKey,
    enabled: computed(() => auth.isAuthenticated && id.value !== null),
    queryFn: ({ queryKey: key }) => {
      if (key[3] === null) throw new Error('A customer ID is required')
      return service.getOrders(key[3], key[4])
    },
    placeholderData: (previous, query) =>
      auth.claims?.jti && query?.queryKey[1] === auth.claims.jti && query.queryKey[3] === id.value ? previous : undefined,
  })
}
