<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { AppError } from '@/types/api'
import { useSnackbar } from '@/composables/useSnackbar'
import { useCreateRoleMutation, useUpdateRoleMutation } from '../composables/useRoleMutations'
import { useRoles } from '../composables/useRoles'
import type { RoleResponse } from '../types'

/** A null role creates a new entry; an existing role selects edit mode. */
const props = defineProps<{ modelValue: boolean; role: RoleResponse | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const schema = z.object({ role_name: z.string().trim().min(1) })
type FormValues = z.infer<typeof schema>
const values = reactive<FormValues>({ role_name: '' })
const form = ref<VForm>()
const fieldErrors = ref<Record<string, string>>({})
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const create = useCreateRoleMutation()
const update = useUpdateRoleMutation()
const roleParams = ref({ page: 0, size: 1000 })
const { refetch: refetchRoles } = useRoles(roleParams)
const { show } = useSnackbar()
let generation = 0
let reloadGeneration = 0
onBeforeUnmount(() => { generation++ })
const rules = [(value: string) => schema.shape.role_name.safeParse(value).success || 'Role name is required']

// An immediate watcher handles an initially open dialog; role IDs preserve drafts across cache refreshes.
watch([() => props.modelValue, () => props.role?.id], ([open]) => {
  generation++
  if (!open) return
  values.role_name = props.role?.role_name ?? ''
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  form.value?.resetValidation()
}, { immediate: true, flush: 'sync' })

/**
 * Validates the draft and keeps it available if the server rejects the request.
 * @returns A promise that settles after creation or update.
 */
async function submit(): Promise<void> {
  if (create.isPending.value || update.isPending.value) return
  const opening = generation
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  await nextTick()
  if (opening !== generation || !(await form.value?.validate())?.valid || opening !== generation) return
  try {
    const request = { role_name: values.role_name.trim() }
    if (props.role) await update.mutateAsync({ id: props.role.id, request })
    else await create.mutateAsync(request)
    if (opening !== generation) return
    emit('update:modelValue', false)
  } catch (error) {
    if (opening !== generation) return
    if (error instanceof AppError) {
      if (error.kind === 'FORBIDDEN') return
      if (error.kind === 'NOT_FOUND') {
        show('Role no longer exists.', 'error')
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
 * Reloads the role list after a conflict because no role detail endpoint is documented.
 * @returns A promise that settles after the reload request.
 */
async function reload(): Promise<void> {
  const roleId = props.role?.id
  if (roleId === undefined) {
    message.value = ''
    errorKind.value = null
    return
  }
  const opening = generation
  const request = ++reloadGeneration
  const { data, isSuccess } = await refetchRoles()
  if (opening !== generation || request !== reloadGeneration) return
  const latest = data?.content.find(role => role.id === roleId)
  if (isSuccess && data && !latest && data.totalElements <= data.content.length) {
    show('Role no longer exists.', 'error')
    emit('update:modelValue', false)
    return
  }
  if (!isSuccess || !latest || props.role?.id !== roleId) {
    message.value = 'Unable to reload the role. Please try again.'
    return
  }
  values.role_name = latest.role_name
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  form.value?.resetValidation()
}
</script>

<template>
  <v-dialog :model-value="modelValue" aria-labelledby="role-form-title" :persistent="create.isPending.value || update.isPending.value" max-width="500" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title id="role-form-title" class="pa-6 pb-2">{{ role ? 'Edit Role' : 'New Role' }}</v-card-title>
      <v-card-text>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT'" variant="text" @click="reload">Reload</v-btn>
        </v-alert>
        <v-form id="role-form" ref="form" @submit.prevent="submit">
          <v-text-field v-model="values.role_name" label="Role name" variant="outlined" class="full-width" :rules="rules" :error-messages="fieldErrors.role_name" />
        </v-form>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="create.isPending.value || update.isPending.value" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn type="submit" form="role-form" color="primary" variant="flat" :loading="create.isPending.value || update.isPending.value">Save</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.full-width { width: 100%; }
</style>
