import { computed, type Ref } from 'vue'
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import type { PageResponse } from '@/types/api'
import * as productsService from '../service'
import type { ProductParams, ProductResponse } from '../types'

/**
 * Loads a public product page in a cache entry specific to its filters.
 * @param params - Reactive zero-based pagination and filter parameters.
 * @returns Reactive page data, request status and retry action.
 */
export function useProducts(params: Ref<ProductParams>): UseQueryReturnType<PageResponse<ProductResponse>, Error> {
  // A reactive key and its snapshot bind each response to the filters that requested it.
  const queryKey = computed(() => ['products', 'list', { ...params.value }] as const)
  return useQuery({
    queryKey,
    queryFn: ({ queryKey: key }) => productsService.getAll(key[2]),
    placeholderData: (previous) => previous,
  })
}

/**
 * Loads a public product detail only when its identifier is valid.
 * @param id - Reactive product identifier, or null when the route is invalid.
 * @returns Reactive product data, request status and retry action.
 */
export function useProduct(id: Ref<number | null>): UseQueryReturnType<ProductResponse, Error> {
  // Disabled queries keep invalid route identifiers from reaching the API.
  const queryKey = computed(() => ['products', 'detail', id.value] as const)
  const enabled = computed(() => id.value !== null && Number.isInteger(id.value) && id.value > 0)
  return useQuery({
    queryKey,
    enabled,
    queryFn: ({ queryKey: key }) => {
      if (key[2] === null || !Number.isInteger(key[2]) || key[2] <= 0) {
        throw new Error('Invalid product identifier')
      }
      return productsService.getById(key[2])
    },
  })
}
