<script setup lang="ts">
// This routed view has no local state; navigation remains the responsibility of Vue Router.
</script>

<template>
  <section class="not-found" aria-labelledby="not-found-title">
    <v-avatar color="primary" variant="tonal" rounded="xl" size="76">
      <v-icon icon="mdi-map-marker-question-outline" size="38" />
    </v-avatar>
    <div class="not-found__code">404</div>
    <h1 id="not-found-title" class="not-found__title">Page not found</h1>
    <p class="not-found__description">
      The page may have moved, or the address might be incorrect.
    </p>
    <v-btn to="/" color="primary" prepend-icon="mdi-arrow-left" class="not-found__action">
      Back to dashboard
    </v-btn>
  </section>
</template>

<style scoped>
.not-found {
  display: flex;
  min-height: 60vh;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 2rem;
  text-align: center;
}

.not-found__code {
  margin-top: 1.25rem;
  color: rgb(var(--v-theme-primary));
  font-size: clamp(3.5rem, 10vw, 5.5rem);
  font-weight: 800;
  letter-spacing: -0.07em;
  line-height: 1;
}

.not-found__title {
  margin: 0.6rem 0 0;
  color: rgb(var(--v-theme-on-surface));
  font-size: 1.5rem;
  font-weight: 700;
}

.not-found__description {
  max-width: 28rem;
  margin-top: 0.55rem;
  color: rgba(var(--v-theme-on-surface), 0.66);
}

.not-found__action {
  margin-top: 1.5rem;
}
</style>
