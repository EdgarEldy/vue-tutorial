<script setup lang="ts">
/**
 * Describes the explanation shown when a resource collection has no records.
 */
interface Props {
  /** Concise heading that names the empty collection state. */
  title?: string
  /** Guidance that helps the user understand what they can do next. */
  description?: string
  /** Material Design icon that visually reinforces the empty state. */
  icon?: string
}

withDefaults(defineProps<Props>(), {
  title: 'Nothing here yet',
  description: 'There are no items to display.',
  icon: 'mdi-inbox-outline',
})
</script>

<template>
  <v-card class="empty-state" variant="outlined" rounded="lg">
    <v-icon class="empty-state__icon" :icon="icon" color="primary" size="40" />
    <h2 class="empty-state__title">{{ title }}</h2>
    <p class="empty-state__description">{{ description }}</p>
    <div v-if="$slots.actions" class="empty-state__actions">
      <slot name="actions" />
    </div>
  </v-card>
</template>

<style scoped>
.empty-state {
  display: flex;
  min-height: 15rem;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  text-align: center;
  background: rgba(var(--v-theme-surface), 0.72);
}

.empty-state__icon {
  margin-bottom: 0.75rem;
}

.empty-state__title {
  margin: 0;
  color: rgb(var(--v-theme-on-surface));
  font-size: 1.125rem;
  font-weight: 600;
}

.empty-state__description {
  max-width: 32rem;
  margin-top: 0.5rem;
  color: rgba(var(--v-theme-on-surface), 0.68);
}

.empty-state__actions {
  margin-top: 1.25rem;
}
</style>
