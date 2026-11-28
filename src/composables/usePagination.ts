import { ref, watch, type Ref } from 'vue'

/**
 * Keeps API pagination parameters together and resets to the first result after filters change.
 * API page numbers remain zero-based; views can translate Vuetify's one-based table pages.
 */
export interface PaginationState {
  page: Ref<number>
  size: Ref<number>
  sort: Ref<string>
  resetPage: () => void
}

/**
 * Creates reactive page, size and sort state for contract-compliant server-side lists.
 * @typeParam Filters - The shape of an optional reactive filter object.
 * @param filters - When supplied, deep changes reset pagination to page zero.
 * @returns Reactive API pagination state and a page reset action.
 */
export function usePagination<Filters = unknown>(filters?: Ref<Filters>): PaginationState {
  // The backend contract uses zero-based pages even though Vuetify table controls display from one.
  const page = ref(0)
  const size = ref(10)
  const sort = ref('')

  /**
   * Returns to the first API page after a filter change.
   * @returns Nothing; the reactive page value becomes zero.
   */
  function resetPage(): void {
    page.value = 0
  }

  if (filters) {
    // A deep watch catches nested filter edits, which otherwise could leave the user on an empty page.
    watch(filters, resetPage, { deep: true })
  }

  return { page, size, sort, resetPage }
}
