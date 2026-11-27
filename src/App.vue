<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const verificationFailed = ref(false)

// onMounted runs in the browser after the app is installed, making localStorage restoration safe.
onMounted(async () => {
  verificationFailed.value = !(await authStore.verifyRestoredSession())
})
</script>

<template>
  <v-app>
    <v-alert v-if="verificationFailed" type="error" variant="tonal" closable>
      Unable to verify your session. Please sign in again.
    </v-alert>
    <RouterView />
  </v-app>
</template>
