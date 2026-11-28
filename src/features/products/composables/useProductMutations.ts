import { useMutation, useQueryClient, type UseMutationReturnType } from '@tanstack/vue-query'
import * as productsService from '../service'
import type { ProductRequest, ProductResponse } from '../types'

/** Identifies the product and the replacement fields for an update. */
export interface ProductUpdateVariables {
  id: number
  request: ProductRequest
}

/**
 * Creates a product and refreshes cached product and category representations.
 * @returns A mutation accepting the new product fields.
 */
export function useCreateProduct(): UseMutationReturnType<ProductResponse, Error, ProductRequest, unknown> {
  const client = useQueryClient()
  return useMutation({
    mutationFn: productsService.create,
    // Category details embed products, so both feature caches can become stale.
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['products'] }),
        client.invalidateQueries({ queryKey: ['categories'] }),
      ])
    },
  })
}

/**
 * Replaces a product and refreshes cached lists and embedded category products.
 * @returns A mutation accepting the identifier and replacement fields.
 */
export function useUpdateProduct(): UseMutationReturnType<ProductResponse, Error, ProductUpdateVariables, unknown> {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, request }: ProductUpdateVariables) => productsService.update(id, request),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['products'] }),
        client.invalidateQueries({ queryKey: ['categories'] }),
      ])
    },
  })
}

/**
 * Deletes a product and refreshes caches only after the server accepts deletion.
 * @returns A mutation accepting the product identifier.
 */
export function useDeleteProduct(): UseMutationReturnType<void, Error, number, unknown> {
  const client = useQueryClient()
  return useMutation({
    mutationFn: productsService.delete,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['products'] }),
        client.invalidateQueries({ queryKey: ['categories'] }),
      ])
    },
  })
}
