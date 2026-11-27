<script setup lang="ts">
import { onMounted } from 'vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

// onMounted runs in the browser after the app is installed, making localStorage restoration safe.
onMounted(() => {
  authStore.restoreSession()
})
</script>

<template>
  <v-app>
    <RouterView />
  </v-app>
</template>
