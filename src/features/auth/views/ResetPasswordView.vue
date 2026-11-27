<script setup lang="ts">
import { nextTick, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { AppError } from '@/types/api'
import PasswordVisibilityToggle from '../components/PasswordVisibilityToggle.vue'
import { useResetPasswordMutation } from '../composables/useAuthMutations'

const schema = z.object({ new_password: z.string().min(1), confirm_password: z.string().min(1) })
type FormValues = z.infer<typeof schema>
const values = reactive<FormValues>({ new_password: '', confirm_password: '' })
const form = ref<VForm>()
const passwordVisible = ref(false)
const confirmPasswordVisible = ref(false)
const fieldErrors = ref<Record<string, string>>({})
const errorMessage = ref('')
const route = useRoute()
const router = useRouter()
const mutation = useResetPasswordMutation()
const rules = {
  new_password: [(v: string) => schema.shape.new_password.safeParse(v).success || 'Password is required'],
  confirm_password: [(v: string) => !!v && v === values.new_password || 'Passwords must match'],
}

/**
 * Submits only the passwords in the body and passes the reset token separately.
 * @returns A promise that settles after resetting or displaying the error.
 */
async function submit(): Promise<void> {
  fieldErrors.value = {}
  errorMessage.value = ''
  await nextTick()
  if (!(await form.value?.validate())?.valid) return
  const token = route.query.token
  if (typeof token !== 'string' || !token) {
    errorMessage.value = 'This reset link is invalid. Please request a new one.'
    return
  }
  try {
    await mutation.mutateAsync({ token, request: { ...values } })
    await router.replace('/login')
  } catch (error) {
    if (error instanceof AppError) {
      fieldErrors.value = error.fieldErrors ?? {}
      errorMessage.value = error.message
    } else errorMessage.value = 'Unable to reset your password. Please try again.'
  } finally {
    // Drop the reset token and passwords from mutation state when the request settles.
    mutation.reset()
  }
}
</script>

<template>
  <main class="auth-page">
    <v-card class="auth-card" theme="dark" variant="flat" rounded="xl">
      <div class="brand"><v-avatar color="primary" rounded="lg" size="48"><v-icon icon="mdi-cart-outline" /></v-avatar><strong>ShopAdmin</strong></div>
      <h1>Reset password</h1>
      <p class="subtitle">Choose a new password for your account</p>
      <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-5">{{ errorMessage }}</v-alert>
      <v-form ref="form" @submit.prevent="submit">
        <v-text-field v-model="values.new_password" label="New password" :type="passwordVisible ? 'text' : 'password'" autocomplete="new-password" variant="outlined" :rules="rules.new_password" :error-messages="fieldErrors.new_password">
          <template #append-inner>
            <PasswordVisibilityToggle :visible="passwordVisible" label="New password" @toggle="passwordVisible = !passwordVisible" />
          </template>
        </v-text-field>
        <v-text-field v-model="values.confirm_password" label="Confirm password" :type="confirmPasswordVisible ? 'text' : 'password'" autocomplete="new-password" variant="outlined" :rules="rules.confirm_password" :error-messages="fieldErrors.confirm_password">
          <template #append-inner>
            <PasswordVisibilityToggle :visible="confirmPasswordVisible" label="Confirm password" @toggle="confirmPasswordVisible = !confirmPasswordVisible" />
          </template>
        </v-text-field>
        <v-btn type="submit" color="primary" block size="large" :loading="mutation.isPending.value">Reset password</v-btn>
      </v-form>
      <p class="footer"><RouterLink to="/login">Back to sign in</RouterLink></p>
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
