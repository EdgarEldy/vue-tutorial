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
import OrderFormDialog from '../dialogs/OrderFormDialog.vue'
import OrderStatusDialog from '../dialogs/OrderStatusDialog.vue'
import { useOrders } from '../composables/useOrders'
import { useDeleteOrder } from '../composables/useOrderMutations'
import type { OrderResponse, OrderStatus } from '../types'

const auth = useAuthStore()
const isAdmin = useHasRole('ADMIN')
const page = ref(1)
const size = ref(10)
const search = ref('')
const status = ref<OrderStatus | null>(null)
const params = computed(() => ({ page: page.value - 1, size: size.value }))
const { data, isPending, isFetching, isPlaceholderData, isError, refetch } = useOrders(params)
const deletion = useDeleteOrder()
const selected = ref<OrderResponse | null>(null)
const formOpen = ref(false)
const statusOpen = ref(false)
const deleteOpen = ref(false)
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const reloading = ref(false)
let generation = 0
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const headers = [
  { title: 'Order #', key: 'order_number', sortable: false },
  { title: 'Customer', key: 'customer', sortable: false },
  { title: 'Items', key: 'items', sortable: false },
  { title: 'Total', key: 'total_amount', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Actions', key: 'actions', sortable: false, align: 'end' as const },
]
// The contract exposes no search or status filters: these controls filter only this page.
const visibleOrders = computed(() => {
  const term = search.value.trim().toLowerCase()
  return (data.value?.content ?? []).filter((order) =>
    (!status.value || order.status === status.value) &&
    (!term || `${order.order_number} ${order.customer?.first_name ?? ''} ${order.customer?.last_name ?? ''}`.toLowerCase().includes(term)))
})

watch(() => auth.token, () => {
  generation++
  selected.value = null
  formOpen.value = false
  statusOpen.value = false
  deleteOpen.value = false
  message.value = ''
  errorKind.value = null
  reloading.value = false
  search.value = ''
  status.value = null
  page.value = 1
}, { flush: 'sync' })
onBeforeUnmount(() => { generation++ })

/**
 * Opens an administrative dialog for a current row.
 * @param order - The selected order, or null for checkout.
 * @param target - The administrative action to perform.
 * @returns Nothing; the dialog state is updated.
 */
function open(order: OrderResponse | null, target: 'form' | 'status' | 'delete'): void {
  if (!auth.isAuthenticated || !isAdmin.value || isFetching.value || isPlaceholderData.value) return
  generation++
  selected.value = order
  message.value = ''
  errorKind.value = null
  if (target === 'form') formOpen.value = true
  else if (target === 'status') statusOpen.value = true
  else deleteOpen.value = true
}

/**
 * Deletes a confirmed order while retaining it when the operation fails.
 * @returns A promise that settles after deletion.
 */
async function remove(): Promise<void> {
  const order = selected.value
  if (!order || !deleteOpen.value || !auth.isAuthenticated || !isAdmin.value || deletion.isPending.value || reloading.value) return
  const opening = generation
  const token = auth.token
  const sessionId = auth.claims?.jti
  if (!token || !sessionId) return
  const last = data.value?.content.length === 1
  message.value = ''
  errorKind.value = null
  try {
    await deletion.mutateAsync({ id: order.id, sessionId })
    if (opening !== generation || token !== auth.token) return
    deleteOpen.value = false
    if (last && page.value > 1) page.value--
  } catch (error) {
    if (opening !== generation || token !== auth.token) return
    if (error instanceof AppError && ['FORBIDDEN', 'UNAUTHENTICATED'].includes(error.kind)) return
    errorKind.value = error instanceof AppError ? error.kind : 'SERVER'
    message.value = error instanceof AppError && !['SERVER', 'NETWORK'].includes(error.kind)
      ? error.message : 'Unable to delete the order. Please try again.'
  }
}

/**
 * Reloads the list after a deletion conflict before another attempt.
 * @returns A promise that settles when the list is refreshed.
 */
async function reload(): Promise<void> {
  if (reloading.value || deletion.isPending.value || !auth.isAuthenticated || !isAdmin.value) return
  const opening = generation
  const token = auth.token
  reloading.value = true
  try {
    const result = await refetch()
    if (opening !== generation || token !== auth.token) return
    if (result.isSuccess && result.data) {
      const current = result.data.content.find((order) => order.id === selected.value?.id)
      if (!current) deleteOpen.value = false
      else { selected.value = current; message.value = ''; errorKind.value = null }
    } else message.value = 'Unable to reload orders. Please try again.'
  } finally {
    if (opening === generation) reloading.value = false
  }
}
</script>

<template>
  <div class="pa-6">
    <div class="d-flex align-center justify-space-between mb-4">
      <span class="text-body-2 text-medium-emphasis">{{ data?.totalElements ?? 0 }} orders total</span>
      <v-btn v-role="'ADMIN'" color="primary" prepend-icon="mdi-plus" :disabled="isFetching" @click="open(null, 'form')">New Order</v-btn>
    </div>
    <v-card rounded="lg">
      <div class="d-flex flex-wrap ga-3 pa-4">
        <v-text-field v-model="search" label="Search this page" variant="outlined" density="compact" hide-details style="max-width: 240px" />
        <v-select v-model="status" label="Status on this page" variant="outlined" density="compact" hide-details clearable :items="['PENDING', 'CONFIRMED', 'CANCELLED']" style="max-width: 220px" />
      </div>
      <LoadingSpinner v-if="isPending" label="Loading orders" />
      <ErrorBanner v-else-if="isError" message="Unable to load orders." @retry="refetch()" />
      <EmptyState v-else-if="!isFetching && !data?.totalElements" title="No orders found" description="There are no orders to display." />
      <!-- Server pagination stays authoritative; the local filters apply only to loaded rows. -->
      <v-data-table-server v-else v-model:page="page" v-model:items-per-page="size" :headers="headers" :items="isPlaceholderData ? [] : visibleOrders" :items-length="data?.totalElements ?? 0" :loading="isFetching" :items-per-page-options="[10, 25, 50, 100]">
        <template #[`item.order_number`]="{ item }"><RouterLink :to="{ name: 'order-detail', params: { id: item.id } }" class="font-weight-bold text-primary">{{ item.order_number }}</RouterLink></template>
        <template #[`item.customer`]="{ item }">{{ item.customer ? `${item.customer.first_name} ${item.customer.last_name}` : 'Customer unavailable' }}</template>
        <template #[`item.items`]="{ item }">{{ item.items.length }}</template>
        <template #[`item.total_amount`]="{ item }">{{ money.format(item.total_amount) }}</template>
        <template #[`item.status`]="{ item }"><v-chip size="small" :color="item.status === 'CONFIRMED' ? 'success' : item.status === 'CANCELLED' ? 'error' : 'warning'" variant="tonal">{{ item.status }}</v-chip></template>
        <template #[`item.actions`]="{ item }">
          <v-menu>
            <template #activator="{ props: menuProps }"><v-btn v-bind="menuProps" icon="mdi-dots-vertical" variant="text" :disabled="isFetching" :aria-label="`Actions for ${item.order_number}`" /></template>
            <v-list>
              <v-list-item title="View details" :to="{ name: 'order-detail', params: { id: item.id } }" />
              <v-list-item v-role="'ADMIN'" title="Edit" @click="open(item, 'form')" />
              <v-list-item v-role="'ADMIN'" title="Update status" @click="open(item, 'status')" />
              <v-list-item v-role="'ADMIN'" title="Delete" class="text-error" @click="open(item, 'delete')" />
            </v-list>
          </v-menu>
        </template>
      </v-data-table-server>
    </v-card>
    <OrderFormDialog v-model="formOpen" :order="selected" @not-found="refetch()" />
    <OrderStatusDialog v-model="statusOpen" :order="selected" @not-found="refetch()" />
    <ConfirmDialog v-model="deleteOpen" title="Delete order" message="Delete this order?" confirm-text="Delete" confirm-color="error" :loading="deletion.isPending.value || reloading" @confirm="remove">
      <p>Delete {{ selected?.order_number }}?</p>
      <v-alert v-if="message" type="error" variant="tonal" class="mt-4">{{ message }} <v-btn v-if="errorKind === 'CONFLICT'" variant="text" :loading="reloading" @click="reload">Reload</v-btn></v-alert>
    </ConfirmDialog>
  </div>
</template>
