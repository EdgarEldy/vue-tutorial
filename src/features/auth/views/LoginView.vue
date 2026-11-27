<script setup lang="ts">
import { nextTick, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { useAuthStore } from '@/stores/auth'
import { AppError } from '@/types/api'
import PasswordVisibilityToggle from '../components/PasswordVisibilityToggle.vue'
import { useLoginMutation } from '../composables/useAuthMutations'

const schema = z.object({ email: z.string().email(), password: z.string().min(1) })
type FormValues = z.infer<typeof schema>

const form = ref<VForm>()
const passwordVisible = ref(false)
const rememberMe = ref(true)
// reactive() makes field changes available to both Vuetify and the submit handler.
const values = reactive<FormValues>({ email: '', password: '' })
const fieldErrors = ref<Record<string, string>>({})
const errorMessage = ref('')
const mutation = useLoginMutation()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const rules = {
  email: [(v: string) => schema.shape.email.safeParse(v).success || 'Enter a valid email address'],
  password: [(v: string) => schema.shape.password.safeParse(v).success || 'Password is required'],
}

/**
 * Signs in without redirecting on a login 401 and restores only a safe local return path.
 * @returns A promise that settles after validation and any navigation.
 */
async function submit(): Promise<void> {
  fieldErrors.value = {}
  errorMessage.value = ''
  // Let Vuetify receive cleared server errors before validating a retry.
  await nextTick()
  const result = await form.value?.validate()
  if (!result?.valid) return
  try {
    const response = await mutation.mutateAsync({ ...values })
    auth.setToken(response.access_token, rememberMe.value)
    if (!auth.isAuthenticated || auth.token !== response.access_token) {
      errorMessage.value = 'Unable to establish a valid session. Please try again.'
      return
    }
    const target = route.query.returnUrl
    // Restrict returnUrl to local paths so a crafted query cannot redirect off-site.
    const destination = typeof target === 'string' && target.startsWith('/') &&
      !target.startsWith('//') && !target.includes('\\') ? target : '/categories'
    await router.push(destination)
  } catch (error) {
    if (error instanceof AppError) {
      fieldErrors.value = error.fieldErrors ?? {}
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Unable to sign in. Please try again.'
    }
  } finally {
    // Reset releases mutation variables rather than retaining the password in the cache.
    mutation.reset()
  }
}
</script>

<template>
  <main class="auth-page">
    <v-card class="auth-card" theme="dark" variant="flat" rounded="xl">
      <div class="brand"><v-avatar color="primary" rounded="lg" size="48"><v-icon icon="mdi-cart-outline" /></v-avatar><strong>ShopAdmin</strong></div>
      <h1>Welcome back</h1>
      <p class="subtitle">Sign in to your account to continue</p>
      <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-5" role="alert">{{ errorMessage }}</v-alert>
      <v-form ref="form" @submit.prevent="submit">
        <v-text-field v-model="values.email" label="Email" type="email" autocomplete="email" variant="outlined" :rules="rules.email" :error-messages="fieldErrors.email" />
        <v-text-field v-model="values.password" label="Password" :type="passwordVisible ? 'text' : 'password'" autocomplete="current-password" variant="outlined" :rules="rules.password" :error-messages="fieldErrors.password">
          <template #append-inner>
            <PasswordVisibilityToggle :visible="passwordVisible" label="Password" @toggle="passwordVisible = !passwordVisible" />
          </template>
        </v-text-field>
        <v-checkbox v-model="rememberMe" label="Remember me" density="compact" hide-details />
        <div class="text-right mb-5"><RouterLink to="/forgot-password">Forgot password?</RouterLink></div>
        <v-btn type="submit" color="primary" block size="large" :loading="mutation.isPending.value">Sign in</v-btn>
      </v-form>
      <p class="footer">Don't have an account? <RouterLink to="/register">Create one</RouterLink></p>
    </v-card>
  </main>
</template>

<style scoped>
.auth-page { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #0c0d20; }
.auth-card { width: 100%; max-width: 500px; padding: clamp(24px, 6vw, 44px); background: #16183b; border: 1px solid #282c52; }
.brand { display: flex; align-items: center; gap: 12px; margin-bottom: 36px; font-size: 1.25rem; }
h1 { font-size: 1.8rem; line-height: 1.2; }
.subtitle { color: #a5a9ca; margin: 10px 0 28px; }
a { color: #60a5fa; text-decoration: none; font-weight: 600; }
.footer { text-align: center; color: #a5a9ca; margin-top: 24px; }
</style>
