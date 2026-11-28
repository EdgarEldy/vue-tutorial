import { api } from '@/plugins/axios'
import type { ApiResponse, PageResponse } from '@/types/api'
import type { CustomerOrderResponse, CustomerParams, CustomerRequest, CustomerResponse } from './types'

/**
 * Loads authenticated customer pages, omitting an empty name search.
 * @param params - Zero-based pagination and optional search.
 * @returns The unwrapped customer page.
 */
export async function getAll(params: CustomerParams): Promise<PageResponse<CustomerResponse>> {
  const search = params.search?.trim()
  const response = await api.get<ApiResponse<PageResponse<CustomerResponse>>>('/customers', {
    params: { page: params.page, size: params.size, ...(params.sort ? { sort: params.sort } : {}), ...(search ? { search } : {}) },
  })
  return response.data.data
}

/**
 * Loads one authenticated customer and its ordered product lines.
 * @param id - Customer identifier.
 * @returns The unwrapped customer.
 */
export async function getById(id: number): Promise<CustomerResponse> {
  const response = await api.get<ApiResponse<CustomerResponse>>(`/customers/${id}`)
  return response.data.data
}

/**
 * Loads one page of orders belonging to a customer.
 * @param id - Customer identifier.
 * @param params - Zero-based pagination and optional sort.
 * @returns The unwrapped order page.
 */
export async function getOrders(id: number, params: Omit<CustomerParams, 'search'>): Promise<PageResponse<CustomerOrderResponse>> {
  const sort = params.sort?.trim()
  const response = await api.get<ApiResponse<PageResponse<CustomerOrderResponse>>>(`/customers/${id}/orders`, {
    params: { page: params.page, size: params.size, ...(sort ? { sort } : {}) },
  })
  return response.data.data
}

/**
 * Creates a customer using the authenticated administration client.
 * @param request - Customer fields.
 * @returns The unwrapped created customer.
 */
export async function create(request: CustomerRequest): Promise<CustomerResponse> {
  const response = await api.post<ApiResponse<CustomerResponse>>('/customers', request)
  return response.data.data
}

/**
 * Replaces customer fields using the authenticated administration client.
 * @param id - Customer identifier.
 * @param request - Replacement customer fields.
 * @returns The unwrapped updated customer.
 */
export async function update(id: number, request: CustomerRequest): Promise<CustomerResponse> {
  const response = await api.put<ApiResponse<CustomerResponse>>(`/customers/${id}`, request)
  return response.data.data
}

/**
 * Deletes a customer through the authenticated administration client.
 * @param id - Customer identifier.
 * @returns A promise that resolves after deletion.
 */
async function deleteCustomer(id: number): Promise<void> {
  await api.delete(`/customers/${id}`)
}

export { deleteCustomer as delete }
