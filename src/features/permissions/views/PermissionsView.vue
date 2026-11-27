<script setup lang="ts">
import { computed, ref } from 'vue'
import { roleDirective as vRole } from '@/directives/role'
import { AppError } from '@/types/api'
import { useSnackbar } from '@/composables/useSnackbar'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import ErrorBanner from '@/components/ui/ErrorBanner.vue'
import PermissionFormDialog from '../dialogs/PermissionFormDialog.vue'
import { usePermissions } from '../composables/usePermissions'
import { useDeletePermissionMutation } from '../composables/usePermissionMutations'
import type { PermissionResponse } from '../types'

const page = ref(1)
const size = ref(10)
// The server accepts zero-based pages; Vuetify displays one-based pages.
const params = computed(() => ({ page: page.value - 1, size: size.value }))
const { data, isLoading, isError, refetch } = usePermissions(params)
const mutation = useDeletePermissionMutation()
const { show } = useSnackbar()
const selected = ref<PermissionResponse | null>(null)
const formOpen = ref(false)
const deleteOpen = ref(false)
const message = ref('')
const headers = [
  { title: 'Permission', key: 'permission', sortable: false },
  { title: 'Actions', key: 'actions', sortable: false, align: 'end' as const },
]

/**
 * Opens a destructive confirmation for the selected permission.
 * @param permission - The table row to delete.
 * @returns Nothing; the confirmation becomes visible.
 */
function confirm(permission: PermissionResponse): void {
  selected.value = permission
  message.value = ''
  deleteOpen.value = true
}

/**
 * Deletes a confirmed permission and keeps assigned rows visible on rejection.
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
    } else message.value = 'Unable to delete the permission. Please try again.'
  }
}
</script>

<template>
  <div class="pa-6">
    <div class="d-flex align-center justify-space-between mb-4">
      <span class="text-body-2 text-medium-emphasis">{{ data?.totalElements ?? 0 }} permissions total</span>
      <v-btn v-role="'ADMIN'" color="primary" prepend-icon="mdi-plus" @click="formOpen = true">New Permission</v-btn>
    </div>
    <ErrorBanner v-if="isError" message="Unable to load permissions." @retry="refetch()" />
    <!-- Server-side pagination avoids treating the current page as the complete collection. -->
    <v-data-table-server v-model:page="page" v-model:items-per-page="size" :headers="headers" :items="data?.content ?? []" :items-length="data?.totalElements ?? 0" :loading="isLoading" :items-per-page-options="[10, 25, 50, 100]" class="rounded-lg">
      <template #[`item.permission`]="{ item }"><code>{{ item.resource }}:{{ item.action }}</code></template>
      <template #[`item.actions`]="{ item }">
        <span v-role="'ADMIN'">
        <v-menu>
          <template #activator="{ props }"><v-btn v-bind="props" icon="mdi-dots-vertical" variant="text" aria-label="Permission actions" /></template>
          <v-list><v-list-item title="Delete" class="text-error" @click="confirm(item)" /></v-list>
        </v-menu>
        </span>
      </template>
      <template #no-data>No permissions found.</template>
    </v-data-table-server>
    <PermissionFormDialog v-model="formOpen" />
    <ConfirmDialog v-model="deleteOpen" title="Delete permission" message="Delete this permission?" confirm-text="Delete" confirm-color="error" :loading="mutation.isPending.value" @confirm="remove">
      <p>Delete {{ selected?.resource }}:{{ selected?.action }}?</p>
      <v-alert v-if="message" type="error" variant="tonal" class="mt-4">{{ message }}</v-alert>
    </ConfirmDialog>
  </div>
</template>
