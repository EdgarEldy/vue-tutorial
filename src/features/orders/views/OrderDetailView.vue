<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { roleDirective as vRole } from '@/directives/role'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import EmptyState from '@/components/ui/EmptyState.vue'
import ErrorBanner from '@/components/ui/ErrorBanner.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import OrderStatusDialog from '../dialogs/OrderStatusDialog.vue'
import { useOrder } from '../composables/useOrders'

const route = useRoute()
const auth = useAuthStore()
// Parsing the route reactively also handles navigation between detail pages.
const id = computed(() => {
  const raw = route.params.id
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : null
})
const { data, isPending, isFetching, isError, error, refetch } = useOrder(id)
const statusOpen = ref(false)
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
watch([() => auth.token, id], () => { statusOpen.value = false }, { flush: 'sync' })
</script>

<template>
  <div class="pa-6">
    <v-btn variant="outlined" prepend-icon="mdi-arrow-left" :to="{ name: 'orders' }" class="mb-5">Back to Orders</v-btn>
    <EmptyState v-if="id === null || (error instanceof AppError && error.kind === 'NOT_FOUND')" title="Order not found" description="This order does not exist." />
    <LoadingSpinner v-else-if="isPending" label="Loading order" />
    <ErrorBanner v-else-if="isError" message="Unable to load this order." @retry="refetch()" />
    <template v-else-if="data">
      <div class="d-flex align-center ga-3 mb-5">
        <h2 class="text-h6 font-weight-bold">Order {{ data.order_number }}</h2>
        <v-chip size="small" variant="tonal" :color="data.status === 'CONFIRMED' ? 'success' : data.status === 'CANCELLED' ? 'error' : 'warning'">{{ data.status }}</v-chip>
      </div>
      <v-row class="mb-1">
        <v-col cols="12" md="6">
          <v-card rounded="lg" height="100%">
            <v-card-title class="d-flex align-center justify-space-between">Customer <v-btn v-if="data.customer" variant="outlined" size="small" :to="{ name: 'customer-orders', params: { id: data.customer.id } }">View orders</v-btn></v-card-title>
            <v-card-text v-if="data.customer">
              <div class="font-weight-bold">{{ data.customer.first_name }} {{ data.customer.last_name }}</div>
              <div>{{ data.customer.email }}</div><div>{{ data.customer.telephone }}</div><div>{{ data.customer.address }}</div>
            </v-card-text>
            <v-card-text v-else>Customer unavailable</v-card-text>
          </v-card>
        </v-col>
        <v-col cols="12" md="6">
          <v-card rounded="lg" height="100%">
            <v-card-title>Order Summary</v-card-title>
            <v-card-text>
              <div class="d-flex justify-space-between mb-2"><span>Order number</span><strong>{{ data.order_number }}</strong></div>
              <div class="d-flex justify-space-between mb-2"><span>Status</span><v-chip size="small" variant="tonal" :color="data.status === 'CONFIRMED' ? 'success' : data.status === 'CANCELLED' ? 'error' : 'warning'">{{ data.status }}</v-chip></div>
              <v-divider class="my-3" />
              <div class="d-flex justify-space-between font-weight-bold"><span>Total amount</span><span class="text-primary">{{ money.format(data.total_amount) }}</span></div>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
      <v-card rounded="lg">
        <v-card-title class="d-flex align-center justify-space-between">Order Items <v-btn v-role="'ADMIN'" variant="outlined" size="small" :disabled="isFetching" @click="statusOpen = true">Update Status</v-btn></v-card-title>
        <v-table>
          <thead><tr><th>Product</th><th>Unit price</th><th>Qty</th><th class="text-right">Subtotal</th></tr></thead>
          <tbody><tr v-for="item in data.items" :key="item.id"><td>{{ item.product_name }}</td><td>{{ money.format(item.unit_price) }}</td><td>{{ item.quantity }}</td><td class="text-right">{{ money.format(item.subtotal) }}</td></tr></tbody>
          <tfoot><tr><td colspan="3" class="text-right font-weight-bold">Total amount</td><td class="text-right font-weight-bold text-primary">{{ money.format(data.total_amount) }}</td></tr></tfoot>
        </v-table>
      </v-card>
      <OrderStatusDialog v-model="statusOpen" :order="data" @not-found="refetch()" />
    </template>
  </div>
</template>
