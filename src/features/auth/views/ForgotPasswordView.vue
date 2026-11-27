<script setup lang="ts">
import { nextTick, reactive, ref } from 'vue'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { AppError } from '@/types/api'
import { useForgotPasswordMutation } from '../composables/useAuthMutations'

const schema = z.object({ email: z.string().email() })
type FormValues = z.infer<typeof schema>
const values = reactive<FormValues>({ email: '' })
const form = ref<VForm>()
const fieldErrors = ref<Record<string, string>>({})
const errorMessage = ref('')
const sent = ref(false)
const mutation = useForgotPasswordMutation()
const emailRules = [(v: string) => schema.shape.email.safeParse(v).success || 'Enter a valid email address']

/**
 * Requests a reset link without revealing whether the email is registered.
 * @returns A promise that settles after the request or an actionable transport error.
 */
async function submit(): Promise<void> {
  fieldErrors.value = {}
  errorMessage.value = ''
  await nextTick()
  if (!(await form.value?.validate())?.valid) return
  try {
    await mutation.mutateAsync({ ...values })
    // The same confirmation is shown for every successful backend response.
    sent.value = true
  } catch (error) {
    if (error instanceof AppError) {
      fieldErrors.value = error.fieldErrors ?? {}
      errorMessage.value = error.message
    } else errorMessage.value = 'Unable to send the request. Please try again.'
  }
}
</script>

<template>
  <main class="auth-page">
    <v-card class="auth-card" theme="dark" variant="flat" rounded="xl">
      <div class="brand"><v-avatar color="primary" rounded="lg" size="48"><v-icon icon="mdi-cart-outline" /></v-avatar><strong>ShopAdmin</strong></div>
      <h1>Reset password</h1>
      <p class="subtitle">Enter your email and we'll send you a reset link</p>
      <v-alert v-if="sent" type="success" variant="tonal">If an account exists for this email, a reset link has been sent.</v-alert>
      <template v-else>
        <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-5">{{ errorMessage }}</v-alert>
        <v-form ref="form" @submit.prevent="submit">
          <v-text-field v-model="values.email" label="Email" type="email" autocomplete="email" variant="outlined" :rules="emailRules" :error-messages="fieldErrors.email" />
          <v-btn type="submit" color="primary" block size="large" :loading="mutation.isPending.value">Send reset link</v-btn>
        </v-form>
      </template>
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
