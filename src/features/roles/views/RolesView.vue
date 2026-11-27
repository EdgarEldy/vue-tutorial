<script setup lang="ts">
import { computed, ref } from 'vue'
import { roleDirective as vRole } from '@/directives/role'
import { AppError } from '@/types/api'
import { useSnackbar } from '@/composables/useSnackbar'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import ErrorBanner from '@/components/ui/ErrorBanner.vue'
import RoleFormDialog from '../dialogs/RoleFormDialog.vue'
import ManagePermissionsDialog from '../dialogs/ManagePermissionsDialog.vue'
import { useRoles } from '../composables/useRoles'
import { useDeleteRoleMutation } from '../composables/useRoleMutations'
import type { RoleResponse } from '../types'

const page = ref(1)
const size = ref(10)
// Translate the table's one-based page into the API's zero-based page.
const params = computed(() => ({ page: page.value - 1, size: size.value }))
const { data, isLoading, isError, refetch } = useRoles(params)
const mutation = useDeleteRoleMutation()
const { show } = useSnackbar()
const selected = ref<RoleResponse | null>(null)
const formOpen = ref(false)
const permissionsOpen = ref(false)
const deleteOpen = ref(false)
const message = ref('')
const headers = [
  { title: 'Role', key: 'role_name', sortable: false },
  { title: 'Permissions', key: 'permissions', sortable: false },
  { title: 'Actions', key: 'actions', sortable: false, align: 'end' as const },
]

/**
 * Selects a role and opens the requested action without modifying cached rows.
 * @param role - Selected role, or null when creating one.
 * @param target - Dialog to open.
 * @returns Nothing; the dialog state is updated.
 */
function open(role: RoleResponse | null, target: 'form' | 'permissions' | 'delete'): void {
  selected.value = role
  message.value = ''
  if (target === 'form') formOpen.value = true
  if (target === 'permissions') permissionsOpen.value = true
  if (target === 'delete') deleteOpen.value = true
}

/**
 * Deletes only after confirmation and preserves the row and dialog on rejection.
 * @returns A promise that settles after the request.
 */
async function remove(): Promise<void> {
  if (!selected.value || mutation.isPending.value) return
  message.value = ''
  try {
    await mutation.mutateAsync(selected.value.id)
    deleteOpen.value = false
  } catch (error) {
    if (error instanceof AppError && error.kind === 'FORBIDDEN') {
      show('Accès interdit', 'error')
    } else if (error instanceof AppError && error.kind === 'UNAUTHENTICATED') {
      return
    } else if (error instanceof AppError && !['SERVER', 'NETWORK'].includes(error.kind)) {
      message.value = error.message
    } else message.value = 'Unable to delete the role. Please try again.'
  }
}
</script>

<template>
  <div class="pa-6">
    <div class="d-flex align-center justify-space-between mb-4">
      <span class="text-body-2 text-medium-emphasis">{{ data?.totalElements ?? 0 }} roles total</span>
      <v-btn v-role="'ADMIN'" color="primary" prepend-icon="mdi-plus" @click="open(null, 'form')">New Role</v-btn>
    </div>
    <ErrorBanner v-if="isError" message="Unable to load roles." @retry="refetch()" />
    <!-- The API owns pagination; each table page maps to a distinct query key. -->
    <v-data-table-server v-model:page="page" v-model:items-per-page="size" :headers="headers" :items="data?.content ?? []" :items-length="data?.totalElements ?? 0" :loading="isLoading" :items-per-page-options="[10, 25, 50, 100]" class="rounded-lg">
      <template #[`item.role_name`]="{ item }"><strong>{{ item.role_name }}</strong></template>
      <template #[`item.permissions`]="{ item }">
        <v-chip size="small" color="primary">{{ item.permissions.length }} permissions</v-chip>
      </template>
      <template #[`item.actions`]="{ item }">
        <span v-role="'ADMIN'">
        <v-menu>
          <template #activator="{ props }"><v-btn v-bind="props" icon="mdi-dots-vertical" variant="text" aria-label="Role actions" /></template>
          <v-list>
            <v-list-item title="Edit" @click="open(item, 'form')" />
            <v-list-item title="Manage permissions" @click="open(item, 'permissions')" />
            <v-list-item title="Delete" class="text-error" @click="open(item, 'delete')" />
          </v-list>
        </v-menu>
        </span>
      </template>
      <template #no-data>No roles found.</template>
    </v-data-table-server>
    <RoleFormDialog v-model="formOpen" :role="selected" />
    <ManagePermissionsDialog v-model="permissionsOpen" :role="selected" />
    <ConfirmDialog v-model="deleteOpen" title="Delete role" message="Delete this role?" confirm-text="Delete" confirm-color="error" :loading="mutation.isPending.value" @confirm="remove">
      <p>Delete {{ selected?.role_name }}?</p>
      <v-alert v-if="message" type="error" variant="tonal" class="mt-4">{{ message }}</v-alert>
    </ConfirmDialog>
  </div>
</template>
