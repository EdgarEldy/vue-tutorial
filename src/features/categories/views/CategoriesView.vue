<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { roleDirective as vRole } from '@/directives/role'
import { useHasRole } from '@/composables/useHasRole'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import ErrorBanner from '@/components/ui/ErrorBanner.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import CategoryFormDialog from '../dialogs/CategoryFormDialog.vue'
import { useCategories } from '../composables/useCategories'
import { useDeleteCategory } from '../composables/useCategoryMutations'
import type { CategoryResponse } from '../types'

const auth = useAuthStore()
const isAdmin = useHasRole('ADMIN')
const page = ref(1)
const size = ref(10)
// Vuetify pages start at one; the API uses zero-based pages.
const params = computed(() => ({ page: page.value - 1, size: size.value }))
const { data, isPending, isFetching, isPlaceholderData, isError, refetch } = useCategories(params)
const deletion = useDeleteCategory()
const selected = ref<CategoryResponse | null>(null)
const formOpen = ref(false)
const deleteOpen = ref(false)
const deleteMessage = ref('')
const rowErrors = ref<Record<number, string>>({})
let generation = 0
const headers = computed(() => [
  { title: 'Name', key: 'category_name', sortable: false },
  { title: 'Created', key: 'created_at', sortable: false },
  ...(isAdmin.value ? [{ title: 'Actions', key: 'actions', sortable: false, align: 'end' as const }] : []),
])

// In-flight operations cannot affect a new session or an unmounted page.
watch(() => auth.token, () => {
  generation++
  formOpen.value = false
  deleteOpen.value = false
  selected.value = null
  rowErrors.value = {}
}, { flush: 'sync' })
onBeforeUnmount(() => { generation++ })

/**
 * Opens an administrative dialog for the selected category.
 * @param category - Existing category, or null when creating.
 * @param target - Dialog to show.
 * @returns Nothing; dialog state is updated.
 */
function open(category: CategoryResponse | null, target: 'form' | 'delete'): void {
  if (!auth.isAuthenticated || !isAdmin.value || isPlaceholderData.value || isFetching.value) return
  generation++
  selected.value = category
  deleteMessage.value = ''
  if (target === 'form') formOpen.value = true
  else deleteOpen.value = true
}

/**
 * Deletes only on confirmation and retains the row if the server rejects it.
 * @returns A promise that settles after the deletion request.
 */
async function remove(): Promise<void> {
  const category = selected.value
  if (!category || !auth.isAuthenticated || !isAdmin.value || deletion.isPending.value) return
  const opening = generation
  const token = auth.token
  const oldPage = page.value
  const lastRow = data.value?.content.length === 1
  deleteMessage.value = ''
  try {
    await deletion.mutateAsync(category.id)
    if (opening !== generation || auth.token !== token) return
    deleteOpen.value = false
    if (lastRow && page.value === oldPage && oldPage > 1) page.value = oldPage - 1
  } catch (error) {
    if (opening !== generation || auth.token !== token) return
    if (error instanceof AppError && (error.kind === 'FORBIDDEN' || error.kind === 'UNAUTHENTICATED')) return
    if (error instanceof AppError && error.kind === 'BUSINESS_RULE') {
      rowErrors.value = { ...rowErrors.value, [category.id]: error.message }
      deleteOpen.value = false
      return
    }
    deleteMessage.value = error instanceof AppError && !['SERVER', 'NETWORK'].includes(error.kind)
      ? error.message : 'Unable to delete the category. Please try again.'
  }
}
</script>

<template>
  <div class="pa-6">
    <div class="d-flex align-center justify-space-between mb-4">
      <span class="text-body-2 text-medium-emphasis">{{ data?.totalElements ?? 0 }} categories total</span>
      <v-btn v-role="'ADMIN'" color="primary" prepend-icon="mdi-plus" :disabled="isFetching" @click="open(null, 'form')">New Category</v-btn>
    </div>
    <LoadingSpinner v-if="isPending" label="Loading categories" />
    <ErrorBanner v-else-if="isError" message="Unable to load categories." @retry="refetch()" />
    <EmptyState v-else-if="!isFetching && !data?.totalElements" title="No categories found" description="There are no categories to display." />
    <!-- Server pagination is not applied a second time to the returned page. -->
    <v-data-table-server
      v-else
      v-model:page="page"
      v-model:items-per-page="size"
      :headers="headers"
      :items="isPlaceholderData ? [] : data?.content ?? []"
      :items-length="data?.totalElements ?? 0"
      :loading="isFetching"
      :items-per-page-options="[10, 25, 50, 100]"
      class="rounded-lg"
    >
      <template #[`item.category_name`]="{ item }">
        <RouterLink :to="{ name: 'category-detail', params: { id: item.id } }" class="font-weight-bold text-primary">{{ item.category_name }}</RouterLink>
        <v-alert v-if="rowErrors[item.id]" type="error" variant="tonal" density="compact" class="my-2">{{ rowErrors[item.id] }}</v-alert>
      </template>
      <template #[`item.created_at`]="{ item }">{{ item.created_at }}</template>
      <template #[`item.actions`]="{ item }">
        <span v-role="'ADMIN'">
          <v-menu>
            <template #activator="{ props }"><v-btn v-bind="props" icon="mdi-dots-vertical" variant="text" :disabled="isFetching" :aria-label="`Actions for ${item.category_name}`" /></template>
            <v-list>
              <v-list-item title="Edit" @click="open(item, 'form')" />
              <v-list-item title="Delete" class="text-error" @click="open(item, 'delete')" />
            </v-list>
          </v-menu>
        </span>
      </template>
    </v-data-table-server>
    <CategoryFormDialog v-model="formOpen" :category="selected" />
    <ConfirmDialog v-model="deleteOpen" title="Delete category" message="Delete this category?" confirm-text="Delete" confirm-color="error" :loading="deletion.isPending.value" @confirm="remove">
      <p>Delete {{ selected?.category_name }}?</p>
      <v-alert v-if="deleteMessage" type="error" variant="tonal" class="mt-4">{{ deleteMessage }}</v-alert>
    </ConfirmDialog>
  </div>
</template>
