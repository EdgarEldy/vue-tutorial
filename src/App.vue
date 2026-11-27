<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useSnackbar } from '@/composables/useSnackbar'

const authStore = useAuthStore()
const verificationStatus = ref<'idle' | 'valid' | 'unauthenticated' | 'unavailable'>('idle')
const { visible: snackbarVisible, message: snackbarMessage, color: snackbarColor } = useSnackbar()

/**
 * Verifies a restored session and keeps retryable transport failures visible.
 * @returns A promise that settles after verification.
 */
async function verifySession(): Promise<void> {
  verificationStatus.value = await authStore.verifyRestoredSession()
}

// onMounted runs in the browser after the app is installed, making localStorage restoration safe.
onMounted(async () => {
  await verifySession()
})
</script>

<template>
  <v-app>
    <v-alert v-if="authStore.storageError" type="error" variant="tonal">
      Browser storage is unavailable. Old credentials may remain; clear this site's storage.
    </v-alert>
    <v-alert v-if="verificationStatus === 'unavailable'" type="error" variant="tonal" closable>
      <span>Unable to verify your session. Check your connection and try again.</span>
      <v-btn variant="outlined" class="ml-3" @click="verifySession">Retry</v-btn>
    </v-alert>
    <RouterView />
    <v-snackbar v-model="snackbarVisible" :color="snackbarColor">{{ snackbarMessage }}</v-snackbar>
  </v-app>
</template>
