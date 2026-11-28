import { useMutation, useQueryClient, type UseMutationReturnType } from '@tanstack/vue-query'
import * as categoriesService from '../service'
import type { CategoryRequest, CategoryResponse } from '../types'

/** Identifies the category and its replacement request. */
export interface CategoryUpdateVariables {
  id: number
  request: CategoryRequest
}

/**
 * Creates a category and refreshes public category pages and details.
 * @returns A mutation accepting the category request.
 */
export function useCreateCategory(): UseMutationReturnType<CategoryResponse, Error, CategoryRequest, unknown> {
  const client = useQueryClient()
  return useMutation({
    mutationFn: categoriesService.create,
    // Public caches must be refreshed even if the submitting session changed meanwhile.
    onSuccess: () => client.invalidateQueries({ queryKey: ['categories'] }),
  })
}

/**
 * Updates a category and invalidates public category and product data.
 * @returns A mutation accepting an identifier and replacement request.
 */
export function useUpdateCategory(): UseMutationReturnType<CategoryResponse, Error, CategoryUpdateVariables, unknown> {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, request }: CategoryUpdateVariables) => categoriesService.update(id, request),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['categories'] }),
        client.invalidateQueries({ queryKey: ['products'] }),
      ])
    },
  })
}

/**
 * Deletes a category only after the server accepts the operation.
 * @returns A mutation accepting a category identifier.
 */
export function useDeleteCategory(): UseMutationReturnType<void, Error, number, unknown> {
  const client = useQueryClient()
  return useMutation({
    mutationFn: categoriesService.delete,
    onSuccess: () => client.invalidateQueries({ queryKey: ['categories'] }),
  })
}
