<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { useQueryClient } from '@tanstack/vue-query'
import { roleDirective as vRole } from '@/directives/role'
import { useHasRole } from '@/composables/useHasRole'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import { useAllCategories } from '@/features/categories/composables/useAllCategories'
import { useProduct } from '../composables/useProducts'
import { useCreateProduct, useUpdateProduct } from '../composables/useProductMutations'
import type { ProductResponse } from '../types'

const props = defineProps<{ modelValue: boolean; product: ProductResponse | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; 'not-found': [] }>()
const schema = z.object({
  product_name: z.string().trim().min(1),
  category_id: z.number().int().positive(),
  unit_price: z.number().positive(),
  description: z.string(),
})
type FormValues = z.infer<typeof schema>
const values = reactive<{ product_name: FormValues['product_name']; category_id: number | null; unit_price: string; description: string }>({
  product_name: '', category_id: null, unit_price: '', description: '',
})
const form = ref<VForm>()
const auth = useAuthStore()
const isAdmin = useHasRole('ADMIN')
const categories = useAllCategories()
const queryClient = useQueryClient()
const create = useCreateProduct()
const update = useUpdateProduct()
const productId = computed(() => props.modelValue ? props.product?.id ?? null : null)
const { refetch } = useProduct(productId)
const validating = ref(false)
const reloading = ref(false)
const pending = computed(() => validating.value || reloading.value || create.isPending.value || update.isPending.value)
const fieldErrors = ref<Record<string, string>>({})
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const nameRules = [(value: string) => schema.shape.product_name.safeParse(value).success || 'Name is required']
const categoryRules = [(value: number | null) => schema.shape.category_id.safeParse(value).success || 'Category is required']
const priceRules = [(value: string) => schema.shape.unit_price.safeParse(Number(value)).success || 'Price must be greater than zero']
let generation = 0

/**
 * Copies the latest product into the editable form.
 * @param product - Product being edited, or null when creating.
 * @returns Nothing; the draft is replaced.
 */
function setDraft(product: ProductResponse | null): void {
  values.product_name = product?.product_name ?? ''
  values.category_id = product?.category_id ?? null
  values.unit_price = product ? String(product.unit_price) : ''
  values.description = product?.description ?? ''
}

watch([() => props.modelValue, () => props.product?.id, () => auth.token], ([open]) => {
  generation++
  validating.value = false
  reloading.value = false
  if (!open) return
  setDraft(props.product)
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  form.value?.resetValidation()
}, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => { generation++ })

/**
 * Validates and submits the current draft.
 * @returns A promise that settles after validation and submission.
 */
async function submit(): Promise<void> {
  if (pending.value || !props.modelValue || !auth.isAuthenticated || !isAdmin.value) return
  const opening = generation
  const token = auth.token
  validating.value = true
  message.value = ''
  fieldErrors.value = {}
  errorKind.value = null
  try {
    await nextTick()
    const result = await form.value?.validate()
    if (opening !== generation || token !== auth.token || !isAdmin.value || !result?.valid) return
    const parsed = schema.safeParse({ ...values, unit_price: Number(values.unit_price) })
    if (!parsed.success) {
      message.value = 'Please check the product fields.'
      return
    }
    const request = { ...parsed.data, description: parsed.data.description.trim() }
    if (props.product) await update.mutateAsync({ id: props.product.id, request })
    else await create.mutateAsync(request)
    if (opening === generation && token === auth.token) emit('update:modelValue', false)
  } catch (error) {
    if (opening !== generation || token !== auth.token) return
    if (error instanceof AppError) {
      if (error.kind === 'FORBIDDEN' || error.kind === 'UNAUTHENTICATED') return
      if (error.kind === 'NOT_FOUND') {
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
 * Replaces a conflicting draft with the latest product.
 * @returns A promise that settles after the reload.
 */
async function reload(): Promise<void> {
  if (pending.value || productId.value === null || !auth.isAuthenticated || !isAdmin.value) return
  const opening = generation
  const id = productId.value
  reloading.value = true
  try {
    // Cancel an older in-flight detail request before asking for post-conflict data.
    await queryClient.cancelQueries({ queryKey: ['products', 'detail', id], exact: true })
    if (opening !== generation || id !== productId.value) return
    const result = await refetch()
    if (opening !== generation || id !== productId.value) return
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
      message.value = 'Unable to reload the product. Please try again.'
      errorKind.value = 'CONFLICT'
    }
  } finally {
    if (opening === generation) reloading.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" aria-labelledby="product-form-title" :persistent="pending" max-width="500" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title id="product-form-title" class="pa-6 pb-2 d-flex align-center justify-space-between">
        {{ product ? 'Edit Product' : 'New Product' }}
        <v-btn icon="mdi-close" variant="text" aria-label="Close" :disabled="pending" @click="emit('update:modelValue', false)" />
      </v-card-title>
      <v-card-text>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT'" variant="text" :loading="reloading" @click="reload">Reload</v-btn>
          <v-btn v-if="errorKind === 'SERVER' || errorKind === 'NETWORK'" variant="text" :disabled="pending" @click="submit">Retry</v-btn>
        </v-alert>
        <v-alert v-if="categories.isError.value" type="error" variant="tonal" class="mb-4">Unable to load categories. <v-btn variant="text" @click="categories.refetch()">Retry</v-btn></v-alert>
        <v-form id="product-form" ref="form" @submit.prevent="submit">
          <v-text-field v-model="values.product_name" label="Name" variant="outlined" :disabled="pending" :rules="nameRules" :error-messages="fieldErrors.product_name" />
          <v-select v-model="values.category_id" label="Category" variant="outlined" :disabled="pending || categories.isPending.value || categories.isError.value" :items="categories.data.value?.content ?? []" item-title="category_name" item-value="id" :rules="categoryRules" :error-messages="fieldErrors.category_id" />
          <v-text-field v-model="values.unit_price" type="number" min="0" step="0.01" label="Price ($)" variant="outlined" :disabled="pending" :rules="priceRules" :error-messages="fieldErrors.unit_price" />
          <v-textarea v-model="values.description" label="Description" variant="outlined" :disabled="pending" :error-messages="fieldErrors.description" />
        </v-form>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="pending" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn v-role="'ADMIN'" type="submit" form="product-form" color="primary" variant="flat" :loading="pending">{{ product ? 'Save changes' : 'Create' }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
