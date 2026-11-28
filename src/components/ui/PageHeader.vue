<script setup lang="ts">
/**
 * Describes the heading area shared by routed list and detail pages.
 */
interface Props {
  /** Primary page title shown at the start of the content area. */
  title: string
  /** Optional supporting sentence below the title. */
  subtitle?: string
}

defineProps<Props>()
</script>

<template>
  <header class="page-header">
    <div class="page-header__copy">
      <h1 class="page-header__title">{{ title }}</h1>
      <p v-if="subtitle" class="page-header__subtitle">{{ subtitle }}</p>
    </div>
    <div v-if="$slots.actions" class="page-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1.5rem;
  margin-bottom: 1.5rem;
}

.page-header__title {
  margin: 0;
  color: rgb(var(--v-theme-on-surface));
  font-size: clamp(1.5rem, 3vw, 2rem);
  font-weight: 700;
  letter-spacing: -0.035em;
}

.page-header__subtitle {
  margin-top: 0.4rem;
  color: rgba(var(--v-theme-on-surface), 0.66);
}

.page-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

@media (max-width: 600px) {
  .page-header {
    flex-direction: column;
  }
}
</style>
