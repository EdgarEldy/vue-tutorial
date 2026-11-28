import { useMutation, useQueryClient, type UseMutationReturnType } from '@tanstack/vue-query'
import * as service from '../service'
import type { CustomerRequest, CustomerResponse } from '../types'

/** Identifies the customer and replacement fields. */
export interface CustomerUpdateVariables {
  id: number
  request: CustomerRequest
}

/**
 * Creates a customer and refreshes cached customer lists.
 * @returns A mutation accepting the customer fields.
 */
export function useCreateCustomer(): UseMutationReturnType<CustomerResponse, Error, CustomerRequest, unknown> {
  const client = useQueryClient()
  return useMutation({
    mutationKey: ['customers'],
    mutationFn: service.create,
    onSuccess: () => client.invalidateQueries({ queryKey: ['customers'] }),
  })
}

/**
 * Updates a customer and refreshes cached customer details.
 * @returns A mutation accepting an identifier and fields.
 */
export function useUpdateCustomer(): UseMutationReturnType<CustomerResponse, Error, CustomerUpdateVariables, unknown> {
  const client = useQueryClient()
  return useMutation({
    mutationKey: ['customers'],
    mutationFn: ({ id, request }: CustomerUpdateVariables) => service.update(id, request),
    onSuccess: () => client.invalidateQueries({ queryKey: ['customers'] }),
  })
}

/**
 * Deletes a customer and refreshes cached customer lists.
 * @returns A mutation accepting the customer identifier.
 */
export function useDeleteCustomer(): UseMutationReturnType<void, Error, number, unknown> {
  const client = useQueryClient()
  return useMutation({
    mutationKey: ['customers'],
    mutationFn: service.delete,
    onSuccess: () => client.invalidateQueries({ queryKey: ['customers'] }),
  })
}
