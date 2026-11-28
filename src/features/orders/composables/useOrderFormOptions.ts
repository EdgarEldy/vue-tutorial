import { computed, type Ref } from 'vue'
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import { type PageResponse } from '@/types/api'
import * as customersService from '@/features/customers/service'
import type { CustomerResponse } from '@/features/customers/types'
import * as productsService from '@/features/products/service'
import type { ProductResponse } from '@/features/products/types'

/**
 * Collects every server page before exposing complete selector options.
 * @param getPage - Existing resource service called with a zero-based page.
 * @returns All items, or rejects if any page fails.
 */
async function loadOptions<T>(getPage: (page: number) => Promise<PageResponse<T>>): Promise<T[]> {
  const items: T[] = []
  let page = 0
  let totalPages: number
  do {
    const result = await getPage(page)
    items.push(...result.content)
    totalPages = result.totalPages
    page++
  } while (page < totalPages)
  return items
}

/**
 * Loads all product and, in edit mode, customer options for the current session.
 * @param open - Whether the order form is open.
 * @param editing - Whether an existing order is being edited.
 * @returns Queries exposing complete options and their loading or error states.
 */
export function useOrderFormOptions(open: Ref<boolean>, editing: Ref<boolean>): {
  products: UseQueryReturnType<ProductResponse[], Error>
  customers: UseQueryReturnType<CustomerResponse[], Error>
} {
  const auth = useAuthStore()
  const products = useQuery({
    queryKey: ['products', 'order-form-options'],
    enabled: open,
    queryFn: () => loadOptions((page) => productsService.getAll({ page, size: 1000 })),
  })
  const customers = useQuery({
    queryKey: computed(() => ['customers', auth.claims?.jti ?? null, 'order-form-options'] as const),
    enabled: computed(() => open.value && editing.value && auth.isAuthenticated),
    queryFn: ({ queryKey }) => {
      const sessionId = queryKey[1]
      const token = auth.token
      return loadOptions((page) => {
        if (!token || !auth.isAuthenticated || auth.token !== token || auth.claims?.jti !== sessionId) {
          throw new Error('Session changed before loading customer options')
        }
        return customersService.getAll({ page, size: 1000 })
      })
    },
  })
  return { products, customers }
}
