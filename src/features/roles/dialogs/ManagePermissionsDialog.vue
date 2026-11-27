<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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
const { data, isLoading, isError, refetch } = usePermissions(params)
const { refetch: refetchRoles } = useRoles(params)
const mutation = useUpdateRolePermissionsMutation()
const { show } = useSnackbar()
const initial = ref<number[]>([])
const selected = ref<number[]>([])
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)

// Preserve the opening snapshot even if a background list refetch changes the prop.
watch(() => props.modelValue, open => {
  if (!open) return
  initial.value = props.role?.permissions.map(permission => permission.id) ?? []
  selected.value = [...initial.value]
  message.value = ''
  errorKind.value = null
})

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
  if (!props.role || !isDirty.value || mutation.isPending.value) return
  message.value = ''
  errorKind.value = null
  try {
    await mutation.mutateAsync({ id: props.role.id, request: diff.value })
    emit('update:modelValue', false)
  } catch (error) {
    if (error instanceof AppError) {
      if (error.kind === 'FORBIDDEN') {
        show('Accès interdit', 'error')
        return
      }

      /**
       * Refreshes the role list after a conflict and replaces the stale assignment snapshot.
       * @returns A promise that settles after the reload request.
       */
      async function reload(): Promise<void> {
        const roleId = props.role?.id
        if (roleId === undefined) return
        const { data: roles, isSuccess } = await refetchRoles()
        const latest = roles?.content.find(role => role.id === roleId)
        if (!isSuccess || !latest || props.role?.id !== roleId) {
          message.value = 'Unable to reload the role. Please try again.'
          return
        }
        initial.value = latest.permissions.map(permission => permission.id)
        selected.value = [...initial.value]
        message.value = ''
        errorKind.value = null
        await refetch()
      }
      if (error.kind === 'UNAUTHENTICATED') return
      errorKind.value = error.kind
      message.value = ['SERVER', 'NETWORK'].includes(error.kind) ? 'Unable to save. Please try again.' : error.message
    } else message.value = 'Unable to save. Please try again.'
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" :persistent="mutation.isPending.value" max-width="500" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title class="pa-6 pb-2">Manage Permissions — {{ role?.role_name }}</v-card-title>
      <v-card-text>
        <p class="mb-4">Select the permissions to assign to this role.</p>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT'" variant="text" @click="reload">Reload</v-btn>
        </v-alert>
        <v-progress-linear v-if="isLoading" indeterminate color="primary" />
        <v-alert v-else-if="isError" type="error" variant="tonal">
          Unable to load permissions.
          <v-btn variant="text" @click="refetch()">Retry</v-btn>
        </v-alert>
        <template v-else>
          <p v-if="!data?.content.length">No permissions available.</p>
          <v-checkbox v-for="permission in data?.content ?? []" :key="permission.id" v-model="selected" :value="permission.id" :label="`${permission.resource}:${permission.action}`" color="primary" hide-details />
        </template>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="mutation.isPending.value" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn color="primary" variant="flat" :loading="mutation.isPending.value" :disabled="!role || !isDirty || isLoading || isError" @click="save">Save</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
