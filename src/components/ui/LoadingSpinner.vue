<script setup lang="ts">
/**
 * Describes the accessible text announced while content is loading.
 */
interface Props {
  /** Accessible description for the current loading operation. */
  label?: string
}

withDefaults(defineProps<Props>(), {
  label: 'Loading',
})
</script>

<template>
  <div class="loading-spinner" role="status" aria-live="polite">
    <v-progress-circular indeterminate color="primary" size="32" />
    <span class="loading-spinner__label">{{ label }}</span>
  </div>
</template>

<style scoped>
.loading-spinner {
  display: flex;
  min-height: 7rem;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  color: rgba(var(--v-theme-on-surface), 0.72);
}

.loading-spinner__label {
  font-size: 0.875rem;
}
</style>
