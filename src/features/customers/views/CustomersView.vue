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
import CustomerFormDialog from '../dialogs/CustomerFormDialog.vue'
import { useCustomers } from '../composables/useCustomers'
import { useDeleteCustomer } from '../composables/useCustomerMutations'
import type { CustomerResponse } from '../types'

const auth = useAuthStore()
const isAdmin = useHasRole('ADMIN')
const page = ref(1)
const size = ref(10)
const search = ref('')
const debouncedSearch = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(timer)
  page.value = 1
  timer = setTimeout(() => {
    page.value = 1
    debouncedSearch.value = value.trim()
  }, 300)
})
const params = computed(() => ({ page: page.value - 1, size: size.value, search: debouncedSearch.value }))
const { data, isPending, isFetching, isPlaceholderData, isError, refetch } = useCustomers(params)
const deletion = useDeleteCustomer()
const selected = ref<CustomerResponse | null>(null)
const formOpen = ref(false)
const deleteOpen = ref(false)
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const reloading = ref(false)
const pageMessage = ref('')
let generation = 0
watch(() => auth.token, () => {
  generation++
  formOpen.value = false
  deleteOpen.value = false
  selected.value = null
  message.value = ''
  errorKind.value = null
  pageMessage.value = ''
  reloading.value = false
  clearTimeout(timer)
  search.value = ''
  debouncedSearch.value = ''
  page.value = 1
}, { flush: 'sync' })
onBeforeUnmount(() => { generation++; clearTimeout(timer) })
const headers = computed(() => [
  { title: 'Name', key: 'name', sortable: false },
  { title: 'Email', key: 'email', sortable: false },
  { title: 'Phone', key: 'telephone', sortable: false },
  { title: 'Spent', key: 'total', sortable: false },
  { title: 'Orders', key: 'orders', sortable: false },
  ...(isAdmin.value ? [{ title: 'Actions', key: 'actions', sortable: false, align: 'end' as const }] : []),
])
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/**
 * Opens an administrative dialog for a current customer.
 * @param customer - Existing customer, or null when creating.
 * @param target - Dialog to open.
 * @returns Nothing; dialog state is updated.
 */
function open(customer: CustomerResponse | null, target: 'form' | 'delete'): void {
  if (!auth.isAuthenticated || !isAdmin.value || isFetching.value || isPlaceholderData.value) return
  generation++
  selected.value = customer
  message.value = ''
  errorKind.value = null
  pageMessage.value = ''
  if (target === 'form') formOpen.value = true
  else deleteOpen.value = true
}

/**
 * Deletes a confirmed customer while retaining rejected rows.
 * @returns A promise that settles after the request.
 */
async function remove(): Promise<void> {
  const customer = selected.value
  if (!customer || !auth.isAuthenticated || !isAdmin.value || deletion.isPending.value || reloading.value) return
  const opening = generation
  const token = auth.token
  const oldPage = page.value
  const lastRow = data.value?.content.length === 1
  message.value = ''
  errorKind.value = null
  try {
    await deletion.mutateAsync(customer.id)
    if (opening !== generation || token !== auth.token) return
    deleteOpen.value = false
    if (lastRow && page.value === oldPage && oldPage > 1) page.value--
  } catch (error) {
    if (opening !== generation || token !== auth.token) return
    if (error instanceof AppError && ['FORBIDDEN', 'UNAUTHENTICATED'].includes(error.kind)) return
    errorKind.value = error instanceof AppError ? error.kind : 'SERVER'
    message.value = error instanceof AppError && !['SERVER', 'NETWORK'].includes(error.kind)
      ? error.message : 'Unable to delete the customer. Please try again.'
  }
}

/**
 * Refreshes the list before retrying a conflicting deletion.
 * @returns A promise that settles after the reload.
 */
async function reloadDeletion(): Promise<void> {
  const customer = selected.value
  if (!customer || !deleteOpen.value || !auth.isAuthenticated || !isAdmin.value || deletion.isPending.value || reloading.value) return
  const opening = generation
  const token = auth.token
  reloading.value = true
  try {
    const result = await refetch()
    if (opening !== generation || token !== auth.token || !deleteOpen.value) return
    if (!result.isSuccess || !result.data) {
      message.value = 'Unable to reload customers. Please try again.'
      errorKind.value = 'CONFLICT'
      return
    }
    const refreshed = result.data.content.find((item) => item.id === customer.id)
    if (!refreshed) {
      deleteOpen.value = false
      pageMessage.value = 'This customer is no longer on the current page.'
      return
    }
    selected.value = refreshed
    message.value = ''
    errorKind.value = null
  } finally {
    if (opening === generation) reloading.value = false
  }
}

/**
 * Reports an edit whose customer disappeared.
 * @returns Nothing; refreshes the current list.
 */
function onNotFound(): void {
  pageMessage.value = 'This customer no longer exists.'
  void refetch()
}
</script>

<template>
  <div class="pa-6">
    <v-alert v-if="pageMessage" type="warning" variant="tonal" class="mb-4" closable @click:close="pageMessage = ''">{{ pageMessage }}</v-alert>
    <div class="d-flex align-center justify-space-between mb-4">
      <span class="text-body-2 text-medium-emphasis">{{ data?.totalElements ?? 0 }} customers total</span>
      <v-btn v-role="'ADMIN'" color="primary" prepend-icon="mdi-plus" :disabled="isFetching" @click="open(null, 'form')">New Customer</v-btn>
    </div>
    <v-card rounded="lg" class="mb-4 pa-4"><v-text-field v-model="search" label="Search customers by name" variant="outlined" density="compact" hide-details /></v-card>
    <LoadingSpinner v-if="isPending" label="Loading customers" />
    <ErrorBanner v-else-if="isError" message="Unable to load customers." @retry="refetch()" />
    <EmptyState v-else-if="!isFetching && !data?.totalElements" title="No customers found" description="There are no customers to display." />
    <v-data-table-server v-else v-model:page="page" v-model:items-per-page="size" :headers="headers" :items="isPlaceholderData ? [] : data?.content ?? []" :items-length="data?.totalElements ?? 0" :loading="isFetching" :items-per-page-options="[10, 25, 50, 100]" class="rounded-lg">
      <template #[`item.name`]="{ item }"><RouterLink :to="{ name: 'customer-detail', params: { id: item.id } }" class="font-weight-bold text-primary">{{ item.first_name }} {{ item.last_name }}</RouterLink></template>
      <template #[`item.total`]="{ item }">{{ money.format(item.total) }}</template>
      <template #[`item.orders`]="{ item }"><v-btn variant="text" :to="{ name: 'customer-orders', params: { id: item.id } }">View orders</v-btn></template>
      <template #[`item.actions`]="{ item }">
        <span v-role="'ADMIN'"><v-menu>
          <template #activator="{ props }"><v-btn v-bind="props" icon="mdi-dots-vertical" variant="text" :disabled="isFetching" :aria-label="`Actions for ${item.first_name} ${item.last_name}`" /></template>
          <v-list><v-list-item title="Edit" @click="open(item, 'form')" /><v-list-item title="Delete" class="text-error" @click="open(item, 'delete')" /></v-list>
        </v-menu></span>
      </template>
    </v-data-table-server>
    <CustomerFormDialog v-model="formOpen" :customer="selected" @not-found="onNotFound" />
    <ConfirmDialog v-model="deleteOpen" title="Delete customer" message="Delete this customer?" confirm-text="Delete" confirm-color="error" :loading="deletion.isPending.value || reloading" @confirm="remove">
      <p>Delete {{ selected?.first_name }} {{ selected?.last_name }}?</p>
      <v-alert v-if="message" type="error" variant="tonal" class="mt-4">{{ message }} <v-btn v-if="errorKind === 'CONFLICT'" variant="text" :loading="reloading" @click="reloadDeletion">Reload</v-btn></v-alert>
    </ConfirmDialog>
  </div>
</template>
