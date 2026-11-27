<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { useSnackbar } from '@/composables/useSnackbar'
import { AppError } from '@/types/api'
import { useUpdateUserMutation } from '../composables/useUserMutations'
import { useUser } from '../composables/useUsers'
import type { UserResponse } from '../types'

/** Controls the editor and identifies the account without mutating its parent-owned row. */
const props = defineProps<{ modelValue: boolean; user: UserResponse | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const schema = z.object({ username: z.string().trim().min(3).max(50), email: z.string().email() })
type FormValues = z.infer<typeof schema>
const values = reactive<FormValues>({ username: '', email: '' })
const form = ref<VForm>()
const fieldErrors = ref<Record<string, string>>({})
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const mutation = useUpdateUserMutation()
const userId = computed(() => props.modelValue ? props.user?.id ?? null : null)
const { refetch: refetchUser } = useUser(userId)
const { show } = useSnackbar()
let generation = 0
let reloadGeneration = 0
onBeforeUnmount(() => { generation++ })
const rules = {
  username: [(value: string) => schema.shape.username.safeParse(value).success || 'Username must be 3 to 50 characters'],
  email: [(value: string) => schema.shape.email.safeParse(value).success || 'Enter a valid email address'],
}

// An immediate watcher covers dialogs mounted open; the ID avoids erasing edits on cache refresh.
watch([() => props.modelValue, () => props.user?.id], ([open]) => {
  generation++
  const user = props.user
  if (!open || !user) return
  values.username = user.username
  values.email = user.email
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  form.value?.resetValidation()
}, { immediate: true, flush: 'sync' })

/**
 * Validates and saves the account while preserving the draft on backend errors.
 * @returns A promise that settles after the update or error handling.
 */
async function submit(): Promise<void> {
  if (!props.user || mutation.isPending.value) return
  const opening = generation
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  await nextTick()
  if (opening !== generation || !(await form.value?.validate())?.valid || opening !== generation || !props.user) return
  try {
    await mutation.mutateAsync({ id: props.user.id, request: { ...values } })
    if (opening !== generation) return
    emit('update:modelValue', false)
  } catch (error) {
    if (opening !== generation) return
    if (error instanceof AppError) {
      if (error.kind === 'FORBIDDEN') return
      if (error.kind === 'NOT_FOUND') {
        show('User no longer exists.', 'error')
        emit('update:modelValue', false)
        return
      }

      if (error.kind === 'UNAUTHENTICATED') return
      fieldErrors.value = error.fieldErrors ?? {}
      errorKind.value = error.kind
      message.value = ['SERVER', 'NETWORK'].includes(error.kind) ? 'Unable to save. Please try again.' : error.message
    } else message.value = 'Unable to save. Please try again.'
  }
}

/**
 * Replaces a conflicting draft with the latest documented user detail.
 * @returns A promise that settles after the reload request.
 */
async function reload(): Promise<void> {
  const expectedId = userId.value
  if (expectedId === null) return
  const opening = generation
  const request = ++reloadGeneration
  const { data, isSuccess, error } = await refetchUser()
  if (opening !== generation || request !== reloadGeneration) return
  if (error instanceof AppError && error.kind === 'NOT_FOUND') {
    show('User no longer exists.', 'error')
    emit('update:modelValue', false)
    return
  }
  if (!isSuccess || !data || userId.value !== expectedId) {
    message.value = 'Unable to reload the user. Please try again.'
    return
  }
  values.username = data.username
  values.email = data.email
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  form.value?.resetValidation()
}
</script>

<template>
  <v-dialog :model-value="modelValue" aria-labelledby="edit-user-title" :persistent="mutation.isPending.value" max-width="500" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title id="edit-user-title" class="pa-6 pb-2">Edit user</v-card-title>
      <v-card-text>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT'" variant="text" @click="reload">Reload</v-btn>
        </v-alert>
        <v-form id="edit-user-form" ref="form" @submit.prevent="submit">
          <v-text-field v-model="values.username" label="Username" variant="outlined" class="full-width" :rules="rules.username" :error-messages="fieldErrors.username" />
          <v-text-field v-model="values.email" label="Email" type="email" variant="outlined" class="full-width" :rules="rules.email" :error-messages="fieldErrors.email" />
        </v-form>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="mutation.isPending.value" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn type="submit" form="edit-user-form" color="primary" variant="flat" :loading="mutation.isPending.value">Save</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.full-width { width: 100%; }
</style>
