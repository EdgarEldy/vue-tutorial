<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { AppError } from '@/types/api'
import EmptyState from '@/components/ui/EmptyState.vue'
import ErrorBanner from '@/components/ui/ErrorBanner.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import { useCategory } from '../composables/useCategories'

const route = useRoute()
// A computed route identifier updates the query when Vue Router reuses this view.
const id = computed(() => {
  const raw = route.params.id
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : null
})
const { data, error, isPending, isError, refetch } = useCategory(id)
const notFound = computed(() => id.value === null || (error.value instanceof AppError && error.value.kind === 'NOT_FOUND'))
const headers = [
  { title: 'Name', key: 'product_name', sortable: false },
  { title: 'Description', key: 'description', sortable: false },
  { title: 'Price', key: 'unit_price', sortable: false },
  { title: 'Status', key: 'active', sortable: false },
]
</script>

<template>
  <div class="pa-6">
    <v-btn :to="{ name: 'categories' }" variant="text" prepend-icon="mdi-arrow-left" class="mb-4">Categories</v-btn>
    <EmptyState v-if="notFound" title="Category not found" description="This category no longer exists." />
    <LoadingSpinner v-else-if="isPending" label="Loading category" />
    <ErrorBanner v-else-if="isError" message="Unable to load the category." @retry="refetch()" />
    <template v-else-if="data">
      <v-card rounded="lg" class="mb-6">
        <v-card-title class="pa-6 pb-2">{{ data.category_name }}</v-card-title>
        <v-card-text>
          <div>Created: {{ data.created_at }}</div>
          <div>Updated: {{ data.updated_at }}</div>
        </v-card-text>
      </v-card>
      <h2 class="text-h6 mb-4">Products</h2>
      <EmptyState v-if="data.products.length === 0" title="No products found" description="This category has no products." />
      <!-- Detail products are already embedded in one response, so this table is client-side. -->
      <v-data-table v-else :headers="headers" :items="data.products" class="rounded-lg">
        <template #[`item.product_name`]="{ item }"><strong>{{ item.product_name }}</strong></template>
        <template #[`item.active`]="{ item }"><v-chip size="small" :color="item.active ? 'primary' : undefined">{{ item.active ? 'Active' : 'Inactive' }}</v-chip></template>
      </v-data-table>
    </template>
  </div>
</template>
