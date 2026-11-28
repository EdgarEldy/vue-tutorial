<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { AppError } from '@/types/api'
import { useSnackbar } from '@/composables/useSnackbar'
import { useRoles } from '@/features/roles/composables/useRoles'
import { useUser } from '../composables/useUsers'
import { useUpdateUserRolesMutation } from '../composables/useUserMutations'
import type { UserResponse } from '../types'

/** The selected row supplies an ID; assigned roles are loaded from user detail. */
const props = defineProps<{ modelValue: boolean; user: UserResponse | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const id = computed(() => props.modelValue ? props.user?.id ?? null : null)
const { data: userDetail, isLoading: userLoading, isError: userError, refetch: refetchUser } = useUser(id)
const rolesParams = ref({ page: 0, size: 1000 })
const { data: roles, isLoading: rolesLoading, isError: rolesError, refetch: refetchRoles } = useRoles(rolesParams)
const mutation = useUpdateUserRolesMutation()
const { show } = useSnackbar()
const selected = ref<number[]>([])
const initial = ref<number[]>([])
const initialized = ref(false)
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
let generation = 0
let reloadGeneration = 0
onBeforeUnmount(() => { generation++ })

// Reload detail on every opening; cached data alone may describe an old assignment.
watch(id, async (userId) => {
  const opening = ++generation
  initialized.value = false
  selected.value = []
  initial.value = []
  message.value = ''
  errorKind.value = null
  if (userId === null) return
  await nextTick()
  if (opening === generation) await reload()
}, { flush: 'sync', immediate: true })

// Sets calculate only the changes, never an entire replacement assignment list.
const diff = computed(() => {
  const before = new Set(initial.value)
  const after = new Set(selected.value)
  return {
    add: [...after].filter(roleId => !before.has(roleId)),
    remove: [...before].filter(roleId => !after.has(roleId)),
  }
})
const isDirty = computed(() => diff.value.add.length > 0 || diff.value.remove.length > 0)

/**
 * Submits only changed role IDs and keeps the dialog open when the API rejects them.
 * @returns A promise that settles after the assignment request.
 */
async function save(): Promise<void> {
  if (id.value === null || !initialized.value || !isDirty.value || mutation.isPending.value) return
  message.value = ''
  errorKind.value = null
  const opening = generation
  try {
    await mutation.mutateAsync({ id: id.value, request: diff.value })
    if (opening !== generation) return
    emit('update:modelValue', false)
  } catch (error) {
    if (opening !== generation) return
    if (error instanceof AppError) {
      if (error.kind === 'FORBIDDEN') return
      if (error.kind === 'NOT_FOUND') {
        show('User not found.', 'error')
        emit('update:modelValue', false)
        return
      }
      if (error.kind === 'UNAUTHENTICATED') return
      errorKind.value = error.kind
      message.value = ['SERVER', 'NETWORK'].includes(error.kind) ? 'Unable to save. Please try again.' : error.message
    } else message.value = 'Unable to save. Please try again.'
  }
}

/**
 * Discards the stale assignment draft and reloads the detail after a conflict.
 * @returns A promise that settles when the latest user detail has been requested.
 */
async function reload(): Promise<void> {
  const opening = generation
  const request = ++reloadGeneration
  initialized.value = false
  message.value = ''
  const userId = id.value
  if (userId === null) return
  const { data: detail, isSuccess, error } = await refetchUser()
  if (opening !== generation || request !== reloadGeneration) return
  if (error instanceof AppError && error.kind === 'NOT_FOUND') {
    show('User not found.', 'error')
    emit('update:modelValue', false)
  } else if (isSuccess && id.value === userId && detail?.id === userId) {
    initial.value = detail.roles.map(role => role.id)
    selected.value = [...initial.value]
    initialized.value = true
  } else {
    message.value = 'Unable to load the user. Please try again.'
    errorKind.value = 'NETWORK'
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" aria-labelledby="manage-roles-title" :persistent="mutation.isPending.value" max-width="500" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title id="manage-roles-title" class="pa-6 pb-2">Manage Roles — {{ userDetail?.first_name ?? user?.first_name }} {{ userDetail?.last_name ?? user?.last_name }}</v-card-title>
      <v-card-text>
        <p class="mb-4">Select the roles to assign to this user.</p>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT' || !initialized" variant="text" @click="reload">Reload</v-btn>
        </v-alert>
        <v-progress-linear v-if="userLoading || rolesLoading" indeterminate color="primary" />
        <v-alert v-else-if="userError || rolesError" type="error" variant="tonal">
          Unable to load roles or user.
          <v-btn variant="text" @click="reload(); refetchRoles()">Retry</v-btn>
        </v-alert>
        <template v-else>
          <p v-if="!roles?.content.length">No roles available.</p>
          <v-checkbox v-for="role in roles?.content ?? []" :key="role.id" v-model="selected" :value="role.id" :label="role.role_name" :disabled="!initialized" color="primary" hide-details />
        </template>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="mutation.isPending.value" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn color="primary" variant="flat" :loading="mutation.isPending.value" :disabled="!isDirty || !initialized || userError || rolesError || userLoading || rolesLoading" @click="save">Save</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
