<script setup lang="ts">
/**
 * Describes the request failure and optional retry action presented in the alert.
 */
interface Props {
  /** Safe human-readable message to show without exposing transport internals. */
  message: string
  /** Optional concise heading for the failure state. */
  title?: string
  /** Whether a retry control should be shown. */
  retryable?: boolean
}

withDefaults(defineProps<Props>(), {
  title: 'Something went wrong',
  retryable: true,
})

const emit = defineEmits<{
  /** Requests that the parent repeat the operation that failed. */
  retry: []
}>()
</script>

<template>
  <v-alert
    type="error"
    variant="tonal"
    color="error"
    rounded="lg"
    border="start"
    role="alert"
  >
    <div class="error-banner__content">
      <div>
        <div class="error-banner__title">{{ title }}</div>
        <div class="error-banner__message">{{ message }}</div>
      </div>
      <v-btn
        v-if="retryable"
        variant="outlined"
        color="error"
        prepend-icon="mdi-refresh"
        @click="emit('retry')"
      >
        Retry
      </v-btn>
    </div>
  </v-alert>
</template>

<style scoped>
.error-banner__content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.error-banner__title {
  font-weight: 600;
}

.error-banner__message {
  margin-top: 0.25rem;
  color: rgba(var(--v-theme-on-surface), 0.78);
}

@media (max-width: 600px) {
  .error-banner__content {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
