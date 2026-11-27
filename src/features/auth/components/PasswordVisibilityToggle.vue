<script setup lang="ts">
defineProps<{ visible: boolean; label: string }>()
defineEmits<{ toggle: [] }>()
</script>

<template>
  <v-btn
    type="button"
    variant="text"
    size="small"
    :icon="visible ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
    :aria-label="`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`"
    @click.stop="$emit('toggle')"
  />
</template>
