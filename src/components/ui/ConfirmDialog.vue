<script setup lang="ts">
/**
 * Describes the controlled confirmation dialog's text and action state.
 */
interface Props {
  /** Whether the parent currently displays the dialog. */
  modelValue: boolean
  /** Short title explaining the action that needs confirmation. */
  title: string
  /** Context describing the effect of confirming the action. */
  message: string
  /** Label for the affirmative action. */
  confirmText?: string
  /** Label for dismissing the dialog without confirming. */
  cancelText?: string
  /** Prevents duplicate confirmation while the parent operation is pending. */
  loading?: boolean
  /** Indigo is used for routine confirmation; error is reserved for destructive actions. */
  confirmColor?: 'primary' | 'error'
}

withDefaults(defineProps<Props>(), {
  confirmText: 'Confirm',
  cancelText: 'Cancel',
  loading: false,
  confirmColor: 'primary',
})

const emit = defineEmits<{
  /** Synchronizes the dialog's visibility with its parent. */
  'update:modelValue': [value: boolean]
  /** Asks the parent to perform the confirmed operation. */
  confirm: []
}>()
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    :aria-label="title"
    :persistent="loading"
    max-width="480"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card rounded="lg" class="confirm-dialog">
      <v-card-title class="confirm-dialog__title">{{ title }}</v-card-title>
      <v-card-text class="confirm-dialog__message">
        <slot>{{ message }}</slot>
      </v-card-text>
      <v-card-actions class="confirm-dialog__actions">
        <v-spacer />
        <v-btn
          variant="outlined"
          :disabled="loading"
          @click="emit('update:modelValue', false)"
        >
          {{ cancelText }}
        </v-btn>
        <v-btn
          :color="confirmColor"
          :loading="loading"
          @click="emit('confirm')"
        >
          {{ confirmText }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.confirm-dialog {
  border: 1px solid rgba(var(--v-theme-primary), 0.18);
  background: rgb(var(--v-theme-surface));
}

.confirm-dialog__title {
  padding: 1.5rem 1.5rem 0.5rem;
  color: rgb(var(--v-theme-on-surface));
  font-weight: 700;
}

.confirm-dialog__message {
  color: rgba(var(--v-theme-on-surface), 0.72);
}

.confirm-dialog__actions {
  padding: 0.75rem 1.5rem 1.5rem;
}
</style>
