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
import { useAllCategories } from '@/features/categories/composables/useAllCategories'
import ProductFormDialog from '../dialogs/ProductFormDialog.vue'
import { useProducts } from '../composables/useProducts'
import { useDeleteProduct } from '../composables/useProductMutations'
import type { ProductResponse } from '../types'

const auth = useAuthStore()
const isAdmin = useHasRole('ADMIN')
const page = ref(1)
const size = ref(10)
const name = ref('')
const debouncedName = ref('')
const category = ref<number | null>(null)
const minPrice = ref('')
const maxPrice = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(name, (value) => {
  clearTimeout(timer)
  page.value = 1
  timer = setTimeout(() => {
    page.value = 1
    debouncedName.value = value.trim()
  }, 300)
})
watch([category, minPrice, maxPrice], () => { page.value = 1 })
onBeforeUnmount(() => clearTimeout(timer))

const params = computed(() => ({
  page: page.value - 1,
  size: size.value,
  productName: debouncedName.value,
  categoryId: category.value,
  minPrice: minPrice.value ? Number(minPrice.value) : null,
  maxPrice: maxPrice.value ? Number(maxPrice.value) : null,
}))
/**
 * Checks an optional price filter without treating zero as an empty value.
 * @param value - The field's raw value.
 * @returns Whether the entered value cannot be applied.
 */
function invalidPrice(value: string): boolean {
  return value !== '' && (!Number.isFinite(Number(value)) || Number(value) <= 0)
}
const invalidFilters = computed(() => invalidPrice(minPrice.value) || invalidPrice(maxPrice.value))
const categories = useAllCategories()
const { data, isPending, isFetching, isPlaceholderData, isError, refetch } = useProducts(params)
const deletion = useDeleteProduct()
const selected = ref<ProductResponse | null>(null)
const formOpen = ref(false)
const deleteOpen = ref(false)
const message = ref('')
const pageMessage = ref('')
let generation = 0
watch(() => auth.token, () => {
  generation++
  formOpen.value = false
  deleteOpen.value = false
  selected.value = null
  message.value = ''
  pageMessage.value = ''
}, { flush: 'sync' })
onBeforeUnmount(() => { generation++ })

const headers = computed(() => [
  { title: 'Name', key: 'product_name', sortable: false },
  { title: 'Category', key: 'category_name', sortable: false },
  { title: 'Price', key: 'unit_price', sortable: false },
  { title: 'Status', key: 'active', sortable: false },
  ...(isAdmin.value ? [{ title: 'Actions', key: 'actions', sortable: false, align: 'end' as const }] : []),
])
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/**
 * Opens a product dialog only for an authorized, current list.
 * @param product - Product being edited or deleted, or null when creating.
 * @param target - Dialog to open.
 * @returns Nothing; dialog state is updated.
 */
function open(product: ProductResponse | null, target: 'form' | 'delete'): void {
  if (!auth.isAuthenticated || !isAdmin.value || isFetching.value || isPlaceholderData.value) return
  generation++
  selected.value = product
  message.value = ''
  pageMessage.value = ''
  if (target === 'form') formOpen.value = true
  else deleteOpen.value = true
}

/**
 * Removes the selected product after confirmation.
 * @returns A promise that settles after the request.
 */
async function remove(): Promise<void> {
  const product = selected.value
  if (!product || !auth.isAuthenticated || !isAdmin.value || deletion.isPending.value) return
  const opening = generation
  const token = auth.token
  const oldPage = page.value
  const lastRow = data.value?.content.length === 1
  message.value = ''
  try {
    await deletion.mutateAsync(product.id)
    if (opening !== generation || token !== auth.token) return
    deleteOpen.value = false
    if (lastRow && page.value === oldPage && oldPage > 1) page.value--
  } catch (error) {
    if (opening !== generation || token !== auth.token) return
    if (error instanceof AppError && ['FORBIDDEN', 'UNAUTHENTICATED'].includes(error.kind)) return
    message.value = error instanceof AppError && !['SERVER', 'NETWORK'].includes(error.kind)
      ? error.message : 'Unable to delete the product. Please try again.'
  }
}

/**
 * Reports an edit whose product or category disappeared.
 * @returns Nothing; the current page is refreshed.
 */
function onNotFound(): void {
  pageMessage.value = 'The product or its category no longer exists.'
  void refetch()
}
</script>

<template>
  <div class="pa-6">
    <v-alert v-if="pageMessage" type="warning" variant="tonal" class="mb-4" closable @click:close="pageMessage = ''">{{ pageMessage }}</v-alert>
    <div class="d-flex align-center justify-space-between mb-4">
      <span class="text-body-2 text-medium-emphasis">{{ invalidFilters ? 'Invalid filters' : `${data?.totalElements ?? 0} products total` }}</span>
      <v-btn v-role="'ADMIN'" color="primary" prepend-icon="mdi-plus" :disabled="isFetching || invalidFilters" @click="open(null, 'form')">New Product</v-btn>
    </div>
    <v-card rounded="lg" class="mb-4 pa-4">
      <v-row>
        <v-col cols="12" sm="6" md="3"><v-text-field v-model="name" label="Search products" variant="outlined" density="compact" hide-details /></v-col>
        <v-col cols="12" sm="6" md="3">
          <v-select v-model="category" label="Category" variant="outlined" density="compact" clearable hide-details :items="categories.data.value?.content ?? []" item-title="category_name" item-value="id" :loading="categories.isFetching.value" />
          <v-alert v-if="categories.isError.value" type="error" density="compact">Unable to load categories. <v-btn variant="text" @click="categories.refetch()">Retry</v-btn></v-alert>
        </v-col>
        <v-col cols="6" md="3"><v-text-field v-model="minPrice" type="number" min="0" label="Min price" variant="outlined" density="compact" :aria-invalid="invalidPrice(minPrice)" :error-messages="invalidPrice(minPrice) ? 'Price must be greater than zero' : []" /></v-col>
        <v-col cols="6" md="3"><v-text-field v-model="maxPrice" type="number" min="0" label="Max price" variant="outlined" density="compact" :aria-invalid="invalidPrice(maxPrice)" :error-messages="invalidPrice(maxPrice) ? 'Price must be greater than zero' : []" /></v-col>
      </v-row>
    </v-card>
    <v-alert v-if="invalidFilters" type="warning" variant="tonal">Enter prices greater than zero to apply the filters.</v-alert>
    <LoadingSpinner v-else-if="isPending" label="Loading products" />
    <ErrorBanner v-else-if="isError" message="Unable to load products." @retry="refetch()" />
    <EmptyState v-else-if="!isFetching && !data?.totalElements" title="No products found" description="There are no products to display." />
    <v-data-table-server v-else v-model:page="page" v-model:items-per-page="size" :headers="headers" :items="isPlaceholderData ? [] : data?.content ?? []" :items-length="data?.totalElements ?? 0" :loading="isFetching" :items-per-page-options="[10, 25, 50, 100]" class="rounded-lg">
      <template #[`item.product_name`]="{ item }"><RouterLink :to="{ name: 'product-detail', params: { id: item.id } }" class="font-weight-bold text-primary">{{ item.product_name }}</RouterLink></template>
      <template #[`item.category_name`]="{ item }"><v-chip size="small" color="primary">{{ item.category_name }}</v-chip></template>
      <template #[`item.unit_price`]="{ item }">{{ money.format(item.unit_price) }}</template>
      <template #[`item.active`]="{ item }"><v-chip size="small" :color="item.active ? 'success' : undefined">{{ item.active ? 'Active' : 'Inactive' }}</v-chip></template>
      <template #[`item.actions`]="{ item }">
        <span v-role="'ADMIN'"><v-menu>
          <template #activator="{ props }"><v-btn v-bind="props" icon="mdi-dots-vertical" variant="text" :disabled="isFetching" :aria-label="`Actions for ${item.product_name}`" /></template>
          <v-list><v-list-item title="Edit" @click="open(item, 'form')" /><v-list-item title="Delete" class="text-error" @click="open(item, 'delete')" /></v-list>
        </v-menu></span>
      </template>
    </v-data-table-server>
    <ProductFormDialog v-model="formOpen" :product="selected" @not-found="onNotFound" />
    <ConfirmDialog v-model="deleteOpen" title="Delete product" message="Delete this product?" confirm-text="Delete" confirm-color="error" :loading="deletion.isPending.value" @confirm="remove">
      <p>Delete {{ selected?.product_name }}?</p><v-alert v-if="message" type="error" variant="tonal" class="mt-4">{{ message }}</v-alert>
    </ConfirmDialog>
  </div>
</template>
