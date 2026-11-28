<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useSnackbar } from '@/composables/useSnackbar'
import { queryClient } from '@/plugins/query'

const authStore = useAuthStore()
const router = useRouter()
const verificationStatus = ref<'idle' | 'valid' | 'unauthenticated' | 'unavailable'>('idle')
const { visible: snackbarVisible, message: snackbarMessage, color: snackbarColor } = useSnackbar()

// Authenticated payloads must not remain in the cache after a session is replaced.
watch(() => authStore.claims?.jti, (current, previous) => {
  if (!previous || current === previous) return
  for (const resource of ['customers', 'orders', 'cart']) {
    queryClient.removeQueries({ queryKey: [resource, previous] })
  }
  const cache = queryClient.getMutationCache()
  for (const resource of ['customers', 'orders', 'cart']) {
    for (const mutation of cache.findAll({ mutationKey: [resource] })) cache.remove(mutation)
  }
}, { flush: 'sync' })

/**
 * Verifies restored credentials before displaying routes and redirects failed sessions.
 * @returns A promise that settles after verification.
 */
async function verifySession(): Promise<void> {
  await router.isReady()
  const result = await authStore.verifyRestoredSession()
  if (!authStore.isAuthenticated && router.currentRoute.value.meta.requiresAuth) {
    await router.replace({ path: '/login', query: { returnUrl: router.currentRoute.value.fullPath } })
  }
  verificationStatus.value = result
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
      Unable to verify your session. Please sign in again.
    </v-alert>
    <v-main v-if="verificationStatus === 'idle'" class="d-flex align-center justify-center">
      <v-progress-circular indeterminate color="primary" aria-label="Verifying session" />
    </v-main>
    <RouterView v-else />
    <v-snackbar v-model="snackbarVisible" :color="snackbarColor">{{ snackbarMessage }}</v-snackbar>
  </v-app>
</template>
