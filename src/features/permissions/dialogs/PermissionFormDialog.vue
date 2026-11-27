<script setup lang="ts">
import { nextTick, reactive, ref, watch } from 'vue'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { AppError } from '@/types/api'
import { useSnackbar } from '@/composables/useSnackbar'
import { useCreatePermissionMutation } from '../composables/usePermissionMutations'
import { usePermissions } from '../composables/usePermissions'

/** Controls the creation dialog from the list page. */
const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const schema = z.object({ resource: z.string().trim().min(1), action: z.string().trim().min(1) })
type FormValues = z.infer<typeof schema>
const values = reactive<FormValues>({ resource: '', action: '' })
const form = ref<VForm>()
const fieldErrors = ref<Record<string, string>>({})
const message = ref('')
const errorKind = ref<AppError['kind'] | null>(null)
const mutation = useCreatePermissionMutation()
const params = ref({ page: 0, size: 1000 })
const { refetch: refetchPermissions } = usePermissions(params)
const { show } = useSnackbar()
const rules = {
  resource: [(value: string) => schema.shape.resource.safeParse(value).success || 'Resource is required'],
  action: [(value: string) => schema.shape.action.safeParse(value).success || 'Action is required'],
}

// Each opening begins a fresh draft and clears previous server-side validation.
watch(() => props.modelValue, open => {
  if (!open) return
  values.resource = ''
  values.action = ''
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  form.value?.resetValidation()
})

/**
 * Validates required fields and preserves the dialog when creation fails.
 * @returns A promise that settles after the creation request.
 */
async function submit(): Promise<void> {
  if (mutation.isPending.value) return
  fieldErrors.value = {}
  message.value = ''
  errorKind.value = null
  await nextTick()
  if (!(await form.value?.validate())?.valid) return
  try {
    await mutation.mutateAsync({ resource: values.resource.trim(), action: values.action.trim() })
    emit('update:modelValue', false)
  } catch (error) {
    if (error instanceof AppError) {
      if (error.kind === 'FORBIDDEN') {
        show('Accès interdit', 'error')
        return
      }

      /**
       * Refreshes the list after a creation conflict without discarding the user's draft.
       * @returns A promise that settles after the reload request.
       */
      async function reload(): Promise<void> {
        const { isSuccess } = await refetchPermissions()
        if (!isSuccess) {
          message.value = 'Unable to reload permissions. Please try again.'
          return
        }
        message.value = ''
        errorKind.value = null
      }
      if (error.kind === 'UNAUTHENTICATED') return
      fieldErrors.value = error.fieldErrors ?? {}
      errorKind.value = error.kind
      message.value = ['SERVER', 'NETWORK'].includes(error.kind) ? 'Unable to save. Please try again.' : error.message
    } else message.value = 'Unable to save. Please try again.'
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" :persistent="mutation.isPending.value" max-width="500" @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg">
      <v-card-title class="pa-6 pb-2">New Permission</v-card-title>
      <v-card-text>
        <v-alert v-if="message" type="error" variant="tonal" class="mb-4">
          {{ message }}
          <v-btn v-if="errorKind === 'CONFLICT'" variant="text" @click="reload">Reload</v-btn>
        </v-alert>
        <v-form id="permission-form" ref="form" @submit.prevent="submit">
          <v-text-field v-model="values.resource" label="Resource" variant="outlined" class="full-width" :rules="rules.resource" :error-messages="fieldErrors.resource" />
          <v-text-field v-model="values.action" label="Action" variant="outlined" class="full-width" :rules="rules.action" :error-messages="fieldErrors.action" />
        </v-form>
      </v-card-text>
      <v-card-actions class="px-6 pb-6">
        <v-spacer />
        <v-btn variant="outlined" :disabled="mutation.isPending.value" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn type="submit" form="permission-form" color="primary" variant="flat" :loading="mutation.isPending.value">Save</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.full-width { width: 100%; }
</style>
