<script setup lang="ts">
import { computed, ref } from 'vue'
import { roleDirective as vRole } from '@/directives/role'
import { AppError } from '@/types/api'
import { useProfile } from '@/features/auth/composables/useProfile'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import ErrorBanner from '@/components/ui/ErrorBanner.vue'
import EditUserDialog from '../dialogs/EditUserDialog.vue'
import ManageRolesDialog from '../dialogs/ManageRolesDialog.vue'
import { useUsers } from '../composables/useUsers'
import { useDeleteUserMutation, useLockUserMutation, useUnlockUserMutation } from '../composables/useUserMutations'
import type { UserResponse } from '../types'

const { data: currentUser, isError: profileError, refetch: refetchProfile } = useProfile()
const page = ref(1)
const size = ref(10)
const sort = ref('')
// Vuetify pages start at one, while the API expects zero-based page numbers.
const params = computed(() => ({ page: page.value - 1, size: size.value, sort: sort.value }))
const { data, isFetching, isPlaceholderData, isError, refetch } = useUsers(params)
const deleteMutation = useDeleteUserMutation()
const lockMutation = useLockUserMutation()
const unlockMutation = useUnlockUserMutation()
const selected = ref<UserResponse | null>(null)
const editOpen = ref(false)
const rolesOpen = ref(false)
const deleteOpen = ref(false)
const actionError = ref('')
const retryUser = ref<UserResponse | null>(null)
const headers = [
  { title: 'User', key: 'username', sortable: false },
  { title: 'Email', key: 'email', sortable: false },
  { title: 'Roles', key: 'roles', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Actions', key: 'actions', sortable: false, align: 'end' as const },
]

/**
 * Shows actionable request failures without revealing transport details.
 * @param error - Normalized failure from an administrative mutation.
 * @returns Nothing; the alert or snackbar is updated.
 */
function showError(error: unknown): void {
  // The Axios interceptor owns 401 redirects and the single 403 notification.
  if (error instanceof AppError && ['FORBIDDEN', 'UNAUTHENTICATED'].includes(error.kind)) return
  if (error instanceof AppError && ['BUSINESS_RULE', 'VALIDATION', 'NOT_FOUND', 'CONFLICT'].includes(error.kind)) {
    actionError.value = error.message
  } else {
    actionError.value = 'Unable to complete the request. Please try again.'
  }
}

/**
 * Opens a selected user's administrative dialog.
 * @param user - Row whose details are being changed.
 * @param target - Dialog to display.
 * @returns Nothing; dialog state is controlled by the parent.
 */
function open(user: UserResponse, target: 'edit' | 'roles' | 'delete'): void {
  selected.value = user
  actionError.value = ''
  retryUser.value = null
  if (target === 'edit') editOpen.value = true
  if (target === 'roles') rolesOpen.value = true
  if (target === 'delete') deleteOpen.value = true
}

/**
 * Changes account lock status only when the current account ID is known and not self.
 * @param user - User row to lock or unlock.
 * @returns A promise that settles after the mutation or error display.
 */
async function toggleLock(user: UserResponse): Promise<void> {
  if (!user.account_locked && (!currentUser.value || currentUser.value.id === user.id)) return
  actionError.value = ''
  retryUser.value = null
  try {
    if (user.account_locked) await unlockMutation.mutateAsync(user.id)
    else await lockMutation.mutateAsync(user.id)
  } catch (error) {
    showError(error)
    if (!(error instanceof AppError) || error.kind === 'SERVER' || error.kind === 'NETWORK') retryUser.value = user
  }
}

/**
 * Deletes the selected user only after confirmation and retains the dialog on failure.
 * @returns A promise that settles after deletion or error display.
 */
async function confirmDelete(): Promise<void> {
  if (!selected.value) return
  actionError.value = ''
  try {
    await deleteMutation.mutateAsync(selected.value.id)
    deleteOpen.value = false
  } catch (error) {
    showError(error)
  }
}
</script>

<template>
  <div class="pa-6">
    <div class="d-flex align-center justify-space-between mb-4">
      <span class="text-body-2 text-medium-emphasis">{{ data?.totalElements ?? 0 }} users total</span>
    </div>
    <ErrorBanner v-if="isError" message="Unable to load users." @retry="refetch()" />
    <ErrorBanner v-if="profileError && !currentUser" title="Unable to verify your account" message="Locking is disabled until your account can be verified." @retry="refetchProfile()" />
    <v-alert v-if="actionError && !deleteOpen" type="error" variant="tonal" class="mb-4" closable @click:close="actionError = ''">
      {{ actionError }}
      <v-btn v-if="retryUser" variant="text" @click="toggleLock(retryUser)">Retry</v-btn>
    </v-alert>
    <!-- Server pagination avoids sorting or slicing the current page locally. -->
    <v-data-table-server
      v-if="!isError"
      v-model:page="page"
      v-model:items-per-page="size"
      :headers="headers"
      :items="isPlaceholderData ? [] : data?.content ?? []"
      :items-length="data?.totalElements ?? 0"
      :loading="isFetching"
      :items-per-page-options="[10, 25, 50, 100]"
      class="rounded-lg"
    >
      <template #[`item.username`]="{ item }">
        <div class="d-flex align-center ga-3">
          <v-avatar color="primary" size="32">{{ item.first_name?.charAt(0).toUpperCase() || item.last_name?.charAt(0).toUpperCase() || item.username?.charAt(0).toUpperCase() || '?' }}</v-avatar>
          <strong v-if="item.first_name || item.last_name">{{ item.first_name }} {{ item.last_name }}</strong>
          <strong v-else>{{ item.username }}</strong>
        </div>
      </template>
      <template #[`item.roles`]="{ item }">
        <v-chip v-for="role in item.roles" :key="role.id" color="primary" size="small" class="mr-1">{{ role.role_name }}</v-chip>
        <span v-if="!item.roles.length" class="text-medium-emphasis">See manage roles</span>
      </template>
      <template #[`item.status`]="{ item }">
        <v-chip :color="item.account_locked ? 'error' : item.enabled ? 'success' : 'warning'" size="small">
          {{ item.account_locked ? 'Locked' : item.enabled ? 'Active' : 'Inactive' }}
        </v-chip>
      </template>
      <template #[`item.actions`]="{ item }">
        <span v-role="'ADMIN'">
        <v-menu>
          <template #activator="{ props }">
            <v-btn v-bind="props" icon="mdi-dots-vertical" variant="text" aria-label="User actions" />
          </template>
          <v-list>
            <v-list-item title="Edit" @click="open(item, 'edit')" />
            <v-list-item title="Manage roles" @click="open(item, 'roles')" />
            <v-list-item
              :title="item.account_locked ? 'Unlock' : 'Lock'"
              :disabled="(!item.account_locked && (!currentUser || currentUser.id === item.id)) || lockMutation.isPending.value || unlockMutation.isPending.value"
              @click="toggleLock(item)"
            />
            <v-list-item title="Delete" class="text-error" @click="open(item, 'delete')" />
          </v-list>
        </v-menu>
        </span>
      </template>
      <template #no-data>No users found.</template>
    </v-data-table-server>
    <EditUserDialog v-model="editOpen" :user="selected" />
    <ManageRolesDialog v-model="rolesOpen" :user="selected" />
    <ConfirmDialog v-model="deleteOpen" title="Delete user" message="Delete this user?" confirm-text="Delete" confirm-color="error" :loading="deleteMutation.isPending.value" @confirm="confirmDelete">
      <p>Delete {{ selected?.username }}?</p>
      <v-alert v-if="actionError" type="error" variant="tonal" class="mt-4">{{ actionError }}</v-alert>
    </ConfirmDialog>
  </div>
</template>
