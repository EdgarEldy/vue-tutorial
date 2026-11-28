import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'

/**
 * Shares query caching defaults across feature composables without storing server data in Pinia.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  },
})

/**
 * Exposes the Vue Query plugin for installation by the application entry point.
 */
export { VueQueryPlugin }
