import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query'
import type { PageResponse } from '@/types/api'
import { getAll } from '../service'
import type { CategoryResponse } from '../types'

/**
 * Loads all category pages for selectors without silently truncating the options.
 * @returns A cached query containing the combined public category pages.
 */
export function useAllCategories(): UseQueryReturnType<PageResponse<CategoryResponse>, Error> {
  return useQuery({
    queryKey: ['categories', 'all'],
    queryFn: async () => {
      const first = await getAll({ page: 0, size: 1000 })
      const content = [...first.content]
      for (let page = 1; page < first.totalPages; page++) {
        const next = await getAll({ page, size: 1000 })
        content.push(...next.content)
      }
      return { ...first, content }
    },
  })
}
