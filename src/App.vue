<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useSnackbar } from '@/composables/useSnackbar'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()
const verificationFailed = ref(false)
const { visible: snackbarVisible, message: snackbarMessage, color: snackbarColor } = useSnackbar()

// onMounted runs in the browser after the app is installed, making localStorage restoration safe.
onMounted(async () => {
  verificationFailed.value = !(await authStore.verifyRestoredSession())
  if (verificationFailed.value && route.meta.requiresAuth && !authStore.isAuthenticated) {
    await router.replace({ path: '/login', query: { returnUrl: route.fullPath } })
  }
})
</script>

<template>
  <v-app>
    <v-alert v-if="authStore.storageError" type="error" variant="tonal">
      Browser storage is unavailable. Old credentials may remain; clear this site's storage.
    </v-alert>
    <v-alert v-if="verificationFailed" type="error" variant="tonal" closable>
      Unable to verify your session. Please sign in again.
    </v-alert>
    <RouterView />
    <v-snackbar v-model="snackbarVisible" :color="snackbarColor">{{ snackbarMessage }}</v-snackbar>
  </v-app>
</template>
