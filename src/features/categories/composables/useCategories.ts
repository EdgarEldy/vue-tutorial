import { computed, type Ref } from 'vue'
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import * as categoriesService from '../service'
import type { PageResponse } from '@/types/api'
import type { CategoryParams, CategoryResponse } from '../types'

/**
 * Loads a public, paginated category list under a parameter-specific cache key.
 * @param params - Reactive zero-based pagination parameters.
 * @returns Reactive query data, status and retry action.
 */
export function useCategories(params: Ref<CategoryParams>): UseQueryReturnType<PageResponse<CategoryResponse>, Error> {
  // The key snapshot also supplies the request, avoiding races when the page changes.
  const queryKey = computed(() => ['categories', 'list', { ...params.value }] as const)
  return useQuery({
    queryKey,
    queryFn: ({ queryKey: key }) => categoriesService.getAll(key[2]),
    placeholderData: (previous) => previous,
  })
}

/**
 * Loads a category and its products when a valid identifier is available.
 * @param id - Reactive category identifier, or null for an invalid route.
 * @returns Reactive query data, status and retry action.
 */
export function useCategory(id: Ref<number | null>): UseQueryReturnType<CategoryResponse, Error> {
  // A disabled query never sends an invalid route parameter to the API.
  const queryKey = computed(() => ['categories', 'detail', id.value] as const)
  return useQuery({
    queryKey,
    enabled: computed(() => id.value !== null),
    queryFn: ({ queryKey: key }) => {
      if (key[2] === null) throw new Error('Invalid category identifier')
      return categoriesService.getById(key[2])
    },
  })
}
