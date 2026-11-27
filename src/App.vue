<script setup lang="ts">
import { onMounted } from 'vue'
import { api } from '@/plugins/axios'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

// onMounted runs in the browser after the app is installed, making localStorage restoration safe.
onMounted(async () => {
  authStore.restoreSession()
  const restoredToken = authStore.token
  if (!restoredToken) return

  try {
    await api.get('/auth/me')
  } catch {
    // A newer login must not be cleared by an older restore request.
    if (authStore.token === restoredToken) authStore.clearToken()
    console.error('Unable to verify the restored session.')
  }
})
</script>

<template>
  <v-app>
    <RouterView />
  </v-app>
</template>
