<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { roleDirective as vRole } from '@/directives/role'
import { useHasRole } from '@/composables/useHasRole'
import { useAuthStore } from '@/stores/auth'
import { AppError, type PageResponse } from '@/types/api'
import * as customersService from '@/features/customers/service'
import * as productsService from '@/features/products/service'
import { useCart } from '../composables/useCart'
import { useOrder } from '../composables/useOrders'
import { useCartMutations, useCheckout, useUpdateOrder } from '../composables/useOrderMutations'
import type { OrderResponse } from '../types'

/** Controlled visibility and the optional order being edited. */
const props = defineProps<{ modelValue: boolean; order: OrderResponse | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; 'not-found': [] }>()
const auth = useAuthStore()
const isAdmin = useHasRole('ADMIN')
const schema = z.object({ customer_id: z.number().int().positive(), product_id: z.number().int().positive(), quantity: z.number().int().positive() })
type FormValues = z.infer<typeof schema>
const values = reactive<{ customer_id: FormValues['customer_id'] | null; product_id: FormValues['product_id'] | null; quantity: string }>({ customer_id: null, product_id: null, quantity: '1' })
const form = ref<VForm>()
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

// Each query resolves only after every page succeeds; retry restarts the complete load.
const products = useQuery({
  queryKey: ['products', 'order-form-options'],
  enabled: computed(() => props.modelValue),
  queryFn: () => loadOptions((page) => productsService.getAll({ page, size: 1000 })),
})
const customers = useQuery({
  queryKey: computed(() => ['customers', auth.claims?.jti ?? null, 'order-form-options'] as const),
  enabled: computed(() => props.modelValue && !!props.order && auth.isAuthenticated),
  queryFn: ({ queryKey }) => {
    const sessionId = queryKey[1]
    const token = auth.token
    return loadOptions((page) => {
      // Do not dispatch later pages with credentials from a replacement session.
      if (!token || !auth.isAuthenticated || auth.token !== token || auth.claims?.jti !== sessionId) {
        throw new Error('Session changed before loading customer options')
      }
      return customersService.getAll({ page, size: 1000 })
    })
  },
})
// The edit endpoint is independent of the cart, so the cart query is disabled there.
const cart = useCart(computed(() => props.modelValue && !props.order))
const orderId = computed(() => props.modelValue ? props.order?.id ?? null : null)
const detail = useOrder(orderId)
const cartOps = useCartMutations()
const checkout = useCheckout()
const update = useUpdateOrder()
const busy = ref(false)
const pending = computed(() => busy.value || cartOps.add.isPending.value || cartOps.remove.isPending.value ||
  cartOps.clear.isPending.value || checkout.isPending.value || update.isPending.value)
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const fieldErrors = ref<Record<string, string>>({})
const saved = ref<OrderResponse | null>(null)
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const selectRules = [(value: number | null) => z.number().int().positive().safeParse(value).success || 'Please select an item']
const quantityRules = [(value: string) => schema.shape.quantity.safeParse(Number(value)).success || 'Enter a positive whole number']
let generation = 0

/**
 * Copies an order into the edit draft without accessing the cart.
 * @param order - Existing order, or null for a new draft.
 * @returns Nothing; the draft is replaced.
 */
function setDraft(order: OrderResponse | null): void {
  values.customer_id = order?.customer?.id ?? null
  values.product_id = order?.product?.id ?? null
  values.quantity = order ? String(order.quantity) : '1'
}

watch([() => props.modelValue, () => props.order?.id, () => auth.token], ([open]) => {
  generation++
  busy.value = false
  message.value = ''
  errorKind.value = null
  fieldErrors.value = {}
  saved.value = null
  if (open) setDraft(props.order)
  form.value?.resetValidation()
}, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => { generation++ })

/**
 * Converts normalized API failures into inline dialog feedback.
 * @param error - Error returned by a service operation.
 * @returns Nothing; the dialog remains open for correction or retry.
 */
function showError(error: unknown): void {
  if (error instanceof AppError) {
    if (error.kind === 'UNAUTHENTICATED' || error.kind === 'FORBIDDEN') return
    errorKind.value = error.kind
    fieldErrors.value = error.fieldErrors ?? {}
    message.value = ['SERVER', 'NETWORK'].includes(error.kind) ? 'Unable to complete the request. Please try again.' : error.message
    if (error.kind === 'NOT_FOUND' && props.order) emit('not-found')
  } else {
    errorKind.value = 'SERVER'
    message.value = 'Unable to complete the request. Please try again.'
  }
}

/**
 * Adds a product to the existing cart or directly replaces an edited order.
 * @returns A promise that settles after validation and the server request.
 */
async function submit(): Promise<void> {
  if (pending.value || !props.modelValue || !auth.isAuthenticated || !isAdmin.value || saved.value ||
      products.isFetching.value || products.isError.value || !products.data.value ||
      (props.order && (customers.isFetching.value || customers.isError.value || !customers.data.value))) return
  const opening = generation
  const token = auth.token
  const sessionId = auth.claims?.jti
  if (!token || !sessionId) return
  busy.value = true
  message.value = ''
  fieldErrors.value = {}
  errorKind.value = null
  try {
    await nextTick()
    const result = await form.value?.validate()
    if (opening !== generation || token !== auth.token || !isAdmin.value || !result?.valid) return
    const product = schema.shape.product_id.safeParse(values.product_id)
    const quantity = schema.shape.quantity.safeParse(Number(values.quantity))
    if (!product.success || !quantity.success) return
    if (props.order) {
      const request = schema.safeParse({ customer_id: values.customer_id, product_id: product.data, quantity: quantity.data })
      if (!request.success) return
      const resultOrder = await update.mutateAsync({ id: props.order.id, request: request.data, sessionId })
      if (opening === generation && token === auth.token) saved.value = resultOrder
    } else {
      await cartOps.add.mutateAsync({ request: { product_id: product.data, quantity: quantity.data }, sessionId })
    }
  } catch (error) {
    if (opening === generation && token === auth.token) showError(error)
  } finally {
    if (opening === generation) busy.value = false
  }
}

/**
 * Checks out the loaded cart once, displaying the total returned by the order endpoint.
 * @returns A promise that settles after checkout.
 */
async function placeOrder(): Promise<void> {
  if (pending.value || !props.modelValue || props.order || !auth.isAuthenticated || !isAdmin.value ||
      saved.value || cart.isFetching.value || cart.isError.value || !cart.data.value?.items.length) return
  const opening = generation
  const token = auth.token
  const sessionId = auth.claims?.jti
  if (!token || !sessionId) return
  busy.value = true
  message.value = ''
  errorKind.value = null
  try {
    const result = await checkout.mutateAsync(sessionId)
    if (opening === generation && token === auth.token) saved.value = result
  } catch (error) {
    if (opening === generation && token === auth.token) showError(error)
  } finally {
    if (opening === generation) busy.value = false
  }
}

/**
 * Removes one line or clears the cart only after an explicit user action.
 * @param id - Cart item identifier, or null for all items.
 * @returns A promise that settles after the mutation.
 */
async function removeCartItem(id: number | null): Promise<void> {
  if (pending.value || !props.modelValue || props.order || !auth.isAuthenticated || !isAdmin.value || saved.value) return
  const opening = generation
  const token = auth.token
  const sessionId = auth.claims?.jti
  if (!token || !sessionId) return
  busy.value = true
  message.value = ''
  try {
    if (id === null) await cartOps.clear.mutateAsync(sessionId)
    else await cartOps.remove.mutateAsync({ id, sessionId })
  } catch (error) {
    if (opening === generation && token === auth.token) showError(error)
  } finally {
    if (opening === generation) busy.value = false
  }
}

/**
 * Reloads a conflicting order before allowing another edit.
 * @returns A promise that settles after the detail query.
 */
async function reload(): Promise<void> {
  if (pending.value || !props.order || !auth.isAuthenticated || !isAdmin.value) return
  const opening = generation
  const token = auth.token
  busy.value = true
  try {
    const result = await detail.refetch()
    if (opening !== generation || token !== auth.token) return
    if (result.isSuccess && result.data) {
      setDraft(result.data)
      fieldErrors.value = {}
      message.value = ''
      errorKind.value = null
    } else showError(result.error)
  } finally {
    if (opening === generation) busy.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" :persistent="pending" max-width="560" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title class="pa-6 pb-2 d-flex justify-space-between align-center">
        {{ order ? 'Edit Order' : 'New Order' }}
        <v-btn icon="mdi-close" variant="text" aria-label="Close" :disabled="pending" @click="emit('update:modelValue', false)" />
      </v-card-title>
      <v-card-text>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT' && order" variant="text" :disabled="pending" @click="reload">Reload</v-btn>
        </v-alert>
        <v-alert v-if="saved" type="success" variant="tonal">
          Order {{ saved.order_number }} saved. Total: {{ money.format(saved.total_amount) }}
        </v-alert>
        <template v-else>
          <v-alert v-if="products.isError.value" type="error" variant="tonal" class="mb-4">Unable to load products. <v-btn variant="text" @click="products.refetch()">Retry</v-btn></v-alert>
          <v-alert v-if="order && customers.isError.value" type="error" variant="tonal" class="mb-4">Unable to load customers. <v-btn variant="text" @click="customers.refetch()">Retry</v-btn></v-alert>
          <v-form ref="form" @submit.prevent="submit">
            <v-select v-if="order" v-model="values.customer_id" label="Customer" variant="outlined" class="full-width" :items="customers.data.value ?? []" :item-title="(item) => `${item.first_name} ${item.last_name}`" item-value="id" :rules="selectRules" :error-messages="fieldErrors.customer_id" :disabled="pending || customers.isFetching.value || customers.isError.value || !customers.data.value" />
            <v-select v-model="values.product_id" label="Product" variant="outlined" class="full-width" :items="products.data.value ?? []" item-title="product_name" item-value="id" :rules="selectRules" :error-messages="fieldErrors.product_id" :disabled="pending || products.isFetching.value || products.isError.value || !products.data.value" />
            <v-text-field v-model="values.quantity" label="Quantity" type="number" min="1" step="1" variant="outlined" class="full-width" :rules="quantityRules" :error-messages="fieldErrors.quantity" :disabled="pending" />
            <v-btn v-role="'ADMIN'" type="submit" color="primary" :loading="pending" :disabled="products.isFetching.value || products.isError.value || !products.data.value || (!!order && (customers.isFetching.value || customers.isError.value || !customers.data.value))">{{ order ? 'Save changes' : 'Add to cart' }}</v-btn>
          </v-form>
          <template v-if="!order">
            <v-progress-circular v-if="cart.isPending.value" indeterminate color="primary" class="mt-4" aria-label="Loading cart" />
            <v-alert v-else-if="cart.isError.value" type="error" variant="tonal" class="mt-4">Unable to load cart. <v-btn variant="text" @click="cart.refetch()">Retry</v-btn></v-alert>
            <v-card v-else variant="tonal" color="primary" class="mt-4 pa-4">
              <div v-if="!cart.data.value?.items.length">Your cart is empty.</div>
              <div v-for="item in cart.data.value?.items ?? []" :key="item.id" class="d-flex align-center justify-space-between">
                <span>{{ item.product_name }} × {{ item.quantity }} — {{ money.format(item.subtotal) }}</span>
                <v-btn icon="mdi-delete-outline" variant="text" :disabled="pending" :aria-label="`Remove ${item.product_name}`" @click="removeCartItem(item.id)" />
              </div>
              <div class="font-weight-bold mt-2">Estimated total: {{ money.format(cart.data.value?.total ?? 0) }}</div>
              <v-btn v-if="cart.data.value?.items.length" variant="text" :disabled="pending" @click="removeCartItem(null)">Clear cart</v-btn>
            </v-card>
          </template>
        </template>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="pending" @click="emit('update:modelValue', false)">{{ saved ? 'Close' : 'Cancel' }}</v-btn>
        <v-btn v-if="!order && !saved" v-role="'ADMIN'" color="primary" :disabled="pending || cart.isFetching.value || cart.isError.value || !cart.data.value?.items.length" :loading="checkout.isPending.value" @click="placeOrder">Checkout</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.full-width { width: 100%; }
</style>
