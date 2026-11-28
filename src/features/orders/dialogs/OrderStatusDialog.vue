<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { roleDirective as vRole } from '@/directives/role'
import { useHasRole } from '@/composables/useHasRole'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import { useOrder } from '../composables/useOrders'
import { useUpdateOrderStatus } from '../composables/useOrderMutations'
import type { OrderResponse } from '../types'

/** Controlled visibility and selected order for the status change. */
const props = defineProps<{ modelValue: boolean; order: OrderResponse | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; 'not-found': [] }>()
const auth = useAuthStore()
const isAdmin = useHasRole('ADMIN')
const schema = z.object({ status: z.enum(['PENDING', 'CONFIRMED', 'CANCELLED']) })
type FormValues = z.infer<typeof schema>
const status = ref<FormValues['status']>('PENDING')
const form = ref<VForm>()
const update = useUpdateOrderStatus()
const orderId = computed(() => props.modelValue ? props.order?.id ?? null : null)
const detail = useOrder(orderId)
const busy = ref(false)
const pending = computed(() => busy.value || update.isPending.value)
const fieldErrors = ref<Record<string, string>>({})
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
let generation = 0

watch([() => props.modelValue, () => props.order?.id, () => auth.token], ([open]) => {
  generation++
  busy.value = false
  message.value = ''
  errorKind.value = null
  fieldErrors.value = {}
  if (open) status.value = props.order?.status ?? 'PENDING'
  form.value?.resetValidation()
}, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => { generation++ })

/**
 * Submits only a documented status and keeps rejected changes visible.
 * @returns A promise that settles after validation and the status mutation.
 */
async function submit(): Promise<void> {
  if (pending.value || !props.modelValue || !props.order || !auth.isAuthenticated || !isAdmin.value) return
  const opening = generation
  const token = auth.token
  const sessionId = auth.claims?.jti
  if (!token || !sessionId) return
  const id = props.order.id
  busy.value = true
  message.value = ''
  errorKind.value = null
  fieldErrors.value = {}
  try {
    const result = await form.value?.validate()
    if (opening !== generation || token !== auth.token || !isAdmin.value || !result?.valid) return
    const parsed = schema.safeParse({ status: status.value })
    if (!parsed.success) return
    await update.mutateAsync({ id, request: parsed.data, sessionId })
    if (opening === generation && token === auth.token) emit('update:modelValue', false)
  } catch (error) {
    if (opening !== generation || token !== auth.token) return
    if (error instanceof AppError) {
      if (error.kind === 'UNAUTHENTICATED' || error.kind === 'FORBIDDEN') return
      errorKind.value = error.kind
      fieldErrors.value = error.fieldErrors ?? {}
      message.value = ['SERVER', 'NETWORK'].includes(error.kind) ? 'Unable to update status. Please try again.' : error.message
      if (error.kind === 'NOT_FOUND') emit('not-found')
    } else {
      errorKind.value = 'SERVER'
      message.value = 'Unable to update status. Please try again.'
    }
  } finally {
    if (opening === generation) busy.value = false
  }
}

/**
 * Reloads the order after a conflict and replaces the stale status selection.
 * @returns A promise that settles after reloading the order.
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
      status.value = result.data.status
      message.value = ''
      errorKind.value = null
      fieldErrors.value = {}
    } else if (result.error instanceof AppError && result.error.kind === 'NOT_FOUND') {
      message.value = result.error.message
      emit('not-found')
    } else message.value = 'Unable to reload order. Please try again.'
  } finally {
    if (opening === generation) busy.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" :persistent="pending" max-width="480" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title class="pa-6 pb-2">Update Status</v-card-title>
      <v-card-text>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">{{ message }} <v-btn v-if="errorKind === 'CONFLICT'" variant="text" :disabled="pending" @click="reload">Reload</v-btn></v-alert>
        <v-form id="order-status-form" ref="form" @submit.prevent="submit">
          <v-select v-model="status" label="Status" variant="outlined" class="full-width" :items="schema.shape.status.options" :rules="[(value: string) => schema.shape.status.safeParse(value).success || 'Status is required']" :error-messages="fieldErrors.status" :disabled="pending" />
        </v-form>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="pending" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn v-role="'ADMIN'" type="submit" form="order-status-form" color="primary" :loading="pending">Save</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.full-width { width: 100%; }
</style>
