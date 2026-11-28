<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import type { VForm } from 'vuetify/components'
import { useQueryClient } from '@tanstack/vue-query'
import { z } from 'zod'
import { roleDirective as vRole } from '@/directives/role'
import { useHasRole } from '@/composables/useHasRole'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import { useCustomer } from '../composables/useCustomers'
import { useCreateCustomer, useUpdateCustomer } from '../composables/useCustomerMutations'
import type { CustomerResponse } from '../types'

const props = defineProps<{ modelValue: boolean; customer: CustomerResponse | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; 'not-found': [] }>()
const schema = z.object({
  first_name: z.string().trim().min(1),
  last_name: z.string().trim().min(1),
  telephone: z.string().trim().regex(/^\+?[0-9()\-\s]{7,20}$/),
  email: z.string().trim().email(),
  address: z.string().trim().min(1),
})
type FormValues = z.infer<typeof schema>
const values = reactive<FormValues>({ first_name: '', last_name: '', telephone: '', email: '', address: '' })
const form = ref<VForm>()
const auth = useAuthStore()
const isAdmin = useHasRole('ADMIN')
const queryClient = useQueryClient()
const create = useCreateCustomer()
const update = useUpdateCustomer()
const customerId = computed(() => props.modelValue ? props.customer?.id ?? null : null)
const { refetch } = useCustomer(customerId)
const validating = ref(false)
const reloading = ref(false)
const pending = computed(() => validating.value || reloading.value || create.isPending.value || update.isPending.value)
const fieldErrors = ref<Record<string, string>>({})
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const firstRules = [(value: string) => schema.shape.first_name.safeParse(value).success || 'First name is required']
const lastRules = [(value: string) => schema.shape.last_name.safeParse(value).success || 'Last name is required']
const phoneRules = [(value: string) => schema.shape.telephone.safeParse(value).success || 'Enter a valid telephone number']
const emailRules = [(value: string) => schema.shape.email.safeParse(value).success || 'Enter a valid email address']
const addressRules = [(value: string) => schema.shape.address.safeParse(value).success || 'Address is required']
let generation = 0

/**
 * Copies customer fields into a new draft.
 * @param customer - Existing customer or null when creating.
 * @returns Nothing; the draft is replaced.
 */
function setDraft(customer: CustomerResponse | null): void {
  values.first_name = customer?.first_name ?? ''
  values.last_name = customer?.last_name ?? ''
  values.telephone = customer?.telephone ?? ''
  values.email = customer?.email ?? ''
  values.address = customer?.address ?? ''
}

watch([() => props.modelValue, () => props.customer?.id, () => auth.token], ([open]) => {
  generation++
  validating.value = false
  reloading.value = false
  if (!open) return
  setDraft(props.customer)
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  form.value?.resetValidation()
}, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => { generation++ })

/**
 * Validates and submits the current customer draft.
 * @returns A promise that settles after submission.
 */
async function submit(): Promise<void> {
  if (pending.value || !props.modelValue || !auth.isAuthenticated || !isAdmin.value) return
  const opening = generation
  const token = auth.token
  validating.value = true
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  try {
    await nextTick()
    const result = await form.value?.validate()
    if (opening !== generation || token !== auth.token || !isAdmin.value || !result?.valid) return
    const parsed = schema.safeParse(values)
    if (!parsed.success) {
      message.value = 'Please check the customer fields.'
      return
    }
    if (props.customer) await update.mutateAsync({ id: props.customer.id, request: parsed.data })
    else await create.mutateAsync(parsed.data)
    if (opening === generation && token === auth.token) emit('update:modelValue', false)
  } catch (error) {
    if (opening !== generation || token !== auth.token) return
    if (error instanceof AppError) {
      if (error.kind === 'FORBIDDEN' || error.kind === 'UNAUTHENTICATED') return
      if (error.kind === 'NOT_FOUND' && props.customer) {
        emit('not-found')
        emit('update:modelValue', false)
        return
      }
      fieldErrors.value = error.fieldErrors ?? {}
      errorKind.value = error.kind
      message.value = ['SERVER', 'NETWORK'].includes(error.kind) ? 'Unable to save. Please try again.' : error.message
    } else {
      errorKind.value = 'SERVER'
      message.value = 'Unable to save. Please try again.'
    }
  } finally {
    if (opening === generation) validating.value = false
  }
}

/**
 * Reloads a conflicting customer draft from the server.
 * @returns A promise that settles after the reload.
 */
async function reload(): Promise<void> {
  if (pending.value || customerId.value === null || !auth.isAuthenticated || !isAdmin.value) return
  const opening = generation
  const id = customerId.value
  const sessionId = auth.claims?.jti ?? null
  reloading.value = true
  try {
    await queryClient.cancelQueries({ queryKey: ['customers', sessionId, 'detail', id], exact: true })
    if (opening !== generation || id !== customerId.value) return
    const result = await refetch()
    if (opening !== generation || id !== customerId.value) return
    if (result.isSuccess && result.data) {
      setDraft(result.data)
      fieldErrors.value = {}
      message.value = ''
      errorKind.value = null
      form.value?.resetValidation()
    } else if (result.error instanceof AppError && result.error.kind === 'NOT_FOUND') {
      emit('not-found')
      emit('update:modelValue', false)
    } else {
      message.value = 'Unable to reload the customer. Please try again.'
      errorKind.value = 'CONFLICT'
    }
  } finally {
    if (opening === generation) reloading.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" aria-labelledby="customer-form-title" :persistent="pending" max-width="500" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title id="customer-form-title" class="pa-6 pb-2 d-flex align-center justify-space-between">
        {{ customer ? 'Edit Customer' : 'New Customer' }}
        <v-btn icon="mdi-close" variant="text" aria-label="Close" :disabled="pending" @click="emit('update:modelValue', false)" />
      </v-card-title>
      <v-card-text>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT'" variant="text" :loading="reloading" @click="reload">Reload</v-btn>
          <v-btn v-if="errorKind === 'SERVER' || errorKind === 'NETWORK'" variant="text" :disabled="pending" @click="submit">Retry</v-btn>
        </v-alert>
        <v-form id="customer-form" ref="form" @submit.prevent="submit">
          <v-row><v-col cols="12" sm="6"><v-text-field v-model="values.first_name" label="First name" variant="outlined" :disabled="pending" :rules="firstRules" :error-messages="fieldErrors.first_name" /></v-col>
            <v-col cols="12" sm="6"><v-text-field v-model="values.last_name" label="Last name" variant="outlined" :disabled="pending" :rules="lastRules" :error-messages="fieldErrors.last_name" /></v-col></v-row>
          <v-text-field v-model="values.email" label="Email" type="email" variant="outlined" :disabled="pending" :rules="emailRules" :error-messages="fieldErrors.email" />
          <v-text-field v-model="values.telephone" label="Phone" type="tel" variant="outlined" :disabled="pending" :rules="phoneRules" :error-messages="fieldErrors.telephone" />
          <v-text-field v-model="values.address" label="Address" variant="outlined" :disabled="pending" :rules="addressRules" :error-messages="fieldErrors.address" />
        </v-form>
      </v-card-text>
      <v-card-actions class="px-6 pb-6"><v-spacer />
        <v-btn variant="outlined" :disabled="pending" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn v-role="'ADMIN'" type="submit" form="customer-form" color="primary" variant="flat" :loading="pending">{{ customer ? 'Save changes' : 'Create' }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
