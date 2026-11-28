<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { roleDirective as vRole } from '@/directives/role'
import { useHasRole } from '@/composables/useHasRole'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import { useCategory } from '../composables/useCategories'
import { useCreateCategory, useUpdateCategory } from '../composables/useCategoryMutations'
import type { CategoryResponse } from '../types'

/** A null category selects creation; an existing category selects editing. */
const props = defineProps<{ modelValue: boolean; category: CategoryResponse | null }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  /** Allows the parent to display a message after this dialog closes. */
  'not-found': []
}>()
const auth = useAuthStore()
const isAdmin = useHasRole('ADMIN')
const schema = z.object({ category_name: z.string().trim().min(2) })
type FormValues = z.infer<typeof schema>
const values = reactive<FormValues>({ category_name: '' })
const form = ref<VForm>()
const fieldErrors = ref<Record<string, string>>({})
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const validating = ref(false)
const reloading = ref(false)
const create = useCreateCategory()
const update = useUpdateCategory()
const categoryId = computed(() => props.modelValue ? props.category?.id ?? null : null)
const { refetch } = useCategory(categoryId)
const pending = computed(() => validating.value || reloading.value || create.isPending.value || update.isPending.value)
const rules = [(value: string) => schema.shape.category_name.safeParse(value).success || 'Enter at least 2 characters']
let generation = 0

// Each opening owns its draft; late responses cannot overwrite a later opening.
watch([() => props.modelValue, () => props.category?.id, () => auth.token], ([open]) => {
  generation++
  validating.value = false
  reloading.value = false
  if (!open) return
  values.category_name = props.category?.category_name ?? ''
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  form.value?.resetValidation()
}, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => { generation++ })

/**
 * Validates the draft and submits it without closing on a server rejection.
 * @returns A promise that settles after validation and the request.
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
    if (opening !== generation || auth.token !== token || !result?.valid || !isAdmin.value) return
    const request = { category_name: values.category_name.trim() }
    if (props.category) await update.mutateAsync({ id: props.category.id, request })
    else await create.mutateAsync(request)
    if (opening === generation && auth.token === token) emit('update:modelValue', false)
  } catch (error) {
    if (opening !== generation || auth.token !== token) return
    if (error instanceof AppError) {
      if (error.kind === 'FORBIDDEN' || error.kind === 'UNAUTHENTICATED') return
      if (error.kind === 'NOT_FOUND' && props.category) {
        emit('not-found')
        emit('update:modelValue', false)
        return
      }
      fieldErrors.value = error.fieldErrors ?? {}
      errorKind.value = error.kind
      message.value = error.kind === 'NOT_FOUND' ? 'This category no longer exists.'
        : ['SERVER', 'NETWORK'].includes(error.kind) ? 'Unable to save. Please try again.' : error.message
    } else {
      message.value = 'Unable to save. Please try again.'
      errorKind.value = 'SERVER'
    }
  } finally {
    if (opening === generation) validating.value = false
  }
}

/**
 * Replaces a conflicting draft with the latest documented detail response.
 * @returns A promise that settles after reloading the category.
 */
async function reload(): Promise<void> {
  if (pending.value || categoryId.value === null || !auth.isAuthenticated || !isAdmin.value) return
  const opening = generation
  const id = categoryId.value
  reloading.value = true
  try {
    const result = await refetch()
    if (opening !== generation || categoryId.value !== id) return
    if (result.isSuccess && result.data) {
      values.category_name = result.data.category_name
      fieldErrors.value = {}
      message.value = ''
      errorKind.value = null
      form.value?.resetValidation()
    } else if (result.error instanceof AppError && result.error.kind === 'NOT_FOUND') {
      emit('not-found')
      emit('update:modelValue', false)
    } else {
      message.value = 'Unable to reload the category. Please try again.'
      errorKind.value = 'CONFLICT'
    }
  } finally {
    if (opening === generation) reloading.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" aria-labelledby="category-form-title" :persistent="pending" max-width="500" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title id="category-form-title" class="pa-6 pb-2 d-flex align-center justify-space-between">
        {{ category ? 'Edit Category' : 'New Category' }}
        <v-btn icon="mdi-close" variant="text" aria-label="Close" :disabled="pending" @click="emit('update:modelValue', false)" />
      </v-card-title>
      <v-card-text>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT'" variant="text" :loading="reloading" @click="reload">Reload</v-btn>
          <v-btn v-if="errorKind === 'SERVER' || errorKind === 'NETWORK'" variant="text" :disabled="pending" @click="submit">Retry</v-btn>
        </v-alert>
        <v-form id="category-form" ref="form" @submit.prevent="submit">
          <!-- Freeze the draft until validation, submission or reload has settled. -->
          <v-text-field v-model="values.category_name" label="Name" placeholder="e.g. Electronics" variant="outlined" class="full-width" :disabled="pending" :rules="rules" :error-messages="fieldErrors.category_name" @update:model-value="fieldErrors = {}" />
        </v-form>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="pending" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn v-role="'ADMIN'" type="submit" form="category-form" color="primary" variant="flat" :loading="pending">{{ category ? 'Save changes' : 'Create' }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.full-width { width: 100%; }
</style>
