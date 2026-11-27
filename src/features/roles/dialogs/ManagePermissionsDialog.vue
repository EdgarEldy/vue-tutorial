<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { AppError } from '@/types/api'
import { useSnackbar } from '@/composables/useSnackbar'
import { usePermissions } from '@/features/permissions/composables/usePermissions'
import { useUpdateRolePermissionsMutation } from '../composables/useRoleMutations'
import { useRoles } from '../composables/useRoles'
import type { RoleResponse } from '../types'

/** The list response supplies the role's existing permissions; no role detail endpoint is assumed. */
const props = defineProps<{ modelValue: boolean; role: RoleResponse | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const params = ref({ page: 0, size: 1000 })
const { data, refetch } = usePermissions(params)
const { refetch: refetchRoles } = useRoles(params)
const mutation = useUpdateRolePermissionsMutation()
const { show } = useSnackbar()
const initial = ref<number[]>([])
const selected = ref<number[]>([])
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const initialized = ref(false)
const loading = ref(false)
let generation = 0
let reloadGeneration = 0
onBeforeUnmount(() => { generation++ })

// Each opening receives a fresh snapshot; old asynchronous results cannot replace a new draft.
watch([() => props.modelValue, () => props.role?.id], ([open]) => {
  generation++
  initialized.value = false
  loading.value = false
  initial.value = []
  selected.value = []
  message.value = ''
  errorKind.value = null
  if (open && props.role) void reload()
}, { immediate: true, flush: 'sync' })

const diff = computed(() => {
  const before = new Set(initial.value)
  const after = new Set(selected.value)
  return {
    add: [...after].filter(id => !before.has(id)),
    remove: [...before].filter(id => !after.has(id)),
  }
})
const isDirty = computed(() => diff.value.add.length > 0 || diff.value.remove.length > 0)

/**
 * Sends only changed permission IDs and retains the draft on rejection.
 * @returns A promise that settles after the assignment request.
 */
async function save(): Promise<void> {
  if (!props.role || !initialized.value || !isDirty.value || mutation.isPending.value) return
  message.value = ''
  errorKind.value = null
  const opening = generation
  try {
    await mutation.mutateAsync({ id: props.role.id, request: diff.value })
    if (opening !== generation) return
    emit('update:modelValue', false)
  } catch (error) {
    if (opening !== generation) return
    if (error instanceof AppError) {
      if (error.kind === 'FORBIDDEN') return
      if (error.kind === 'NOT_FOUND') {
        show('Role or permission no longer exists.', 'error')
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
 * Refreshes both lists before allowing edits or replacing a conflicting snapshot.
 * @returns A promise that settles after the reload request.
 */
async function reload(): Promise<void> {
  const roleId = props.role?.id
  if (roleId === undefined) return
  const opening = generation
  const request = ++reloadGeneration
  initialized.value = false
  loading.value = true
  message.value = ''
  const [roleResult, permissionResult] = await Promise.all([refetchRoles(), refetch()])
  if (opening !== generation || request !== reloadGeneration) return
  loading.value = false
  const roles = roleResult.data
  const latest = roles?.content.find(role => role.id === roleId)
  if (!roleResult.isSuccess || !permissionResult.isSuccess || !roles || !permissionResult.data) {
    message.value = 'Unable to load role and permissions. Please try again.'
    errorKind.value = 'NETWORK'
    return
  }
  if (!latest) {
    // A truncated page cannot prove that the role has been deleted.
    if (roles.totalElements > roles.content.length) {
      message.value = 'Unable to find the role in the loaded page. Please try again.'
      errorKind.value = 'NETWORK'
    } else {
      show('Role no longer exists.', 'error')
      emit('update:modelValue', false)
    }
    return
  }
  if (permissionResult.data.totalElements > permissionResult.data.content.length) {
    message.value = 'Unable to load all permissions. Please try again.'
    errorKind.value = 'NETWORK'
    return
  }
  initial.value = latest.permissions.map(permission => permission.id)
  selected.value = [...initial.value]
  message.value = ''
  errorKind.value = null
  initialized.value = true
}
</script>

<template>
  <v-dialog :model-value="modelValue" aria-labelledby="manage-permissions-title" :persistent="mutation.isPending.value" max-width="500" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title id="manage-permissions-title" class="pa-6 pb-2">Manage Permissions — {{ role?.role_name }}</v-card-title>
      <v-card-text>
        <p class="mb-4">Select the permissions to assign to this role.</p>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT' || !initialized" variant="text" @click="reload">Reload</v-btn>
        </v-alert>
        <v-progress-linear v-if="loading" indeterminate color="primary" />
        <template v-else-if="initialized">
          <p v-if="!data?.content.length">No permissions available.</p>
          <v-checkbox v-for="permission in data?.content ?? []" :key="permission.id" v-model="selected" :value="permission.id" :label="`${permission.resource}:${permission.action}`" color="primary" hide-details />
        </template>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="mutation.isPending.value" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn color="primary" variant="flat" :loading="mutation.isPending.value" :disabled="!role || !initialized || !isDirty || loading" @click="save">Save</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
