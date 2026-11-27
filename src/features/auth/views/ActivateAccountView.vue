<script setup lang="ts">
import { nextTick, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { AppError } from '@/types/api'
import { useActivateAccountMutation } from '../composables/useAuthMutations'

const schema = z.object({ email: z.string().email(), activation_code: z.string().regex(/^\d{6}$/) })
type FormValues = z.infer<typeof schema>
const route = useRoute()
const router = useRouter()
const values = reactive<FormValues>({ email: typeof route.query.email === 'string' ? route.query.email : '', activation_code: '' })
const form = ref<VForm>()
const fieldErrors = ref<Record<string, string>>({})
const errorMessage = ref('')
const mutation = useActivateAccountMutation()
const rules = {
  email: [(v: string) => schema.shape.email.safeParse(v).success || 'Enter a valid email address'],
  activation_code: [(v: string) => schema.shape.activation_code.safeParse(v).success || 'Enter the 6-digit code'],
}

/**
 * Submits the email and one-time code while preserving invalid-code feedback inline.
 * @returns A promise that settles after activation or error handling.
 */
async function submit(): Promise<void> {
  fieldErrors.value = {}
  errorMessage.value = ''
  await nextTick()
  if (!(await form.value?.validate())?.valid) return
  try {
    await mutation.mutateAsync({ ...values })
    await router.push('/login')
  } catch (error) {
    if (error instanceof AppError) {
      fieldErrors.value = error.fieldErrors ?? {}
      errorMessage.value = error.message
    } else errorMessage.value = 'Unable to activate your account. Please try again.'
  } finally {
    // Drop the submitted one-time code from mutation state after each attempt.
    mutation.reset()
  }
}
</script>

<template>
  <main class="auth-page">
    <v-card class="auth-card" theme="dark" variant="flat" rounded="xl">
      <div class="activation-icon"><v-icon icon="mdi-email-outline" color="primary" size="44" /></div>
      <h1>Check your email</h1>
      <p class="subtitle">Enter the 6-digit code sent to your email</p>
      <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-5">{{ errorMessage }}</v-alert>
      <v-form ref="form" @submit.prevent="submit">
        <v-text-field v-model="values.email" label="Email" type="email" autocomplete="email" variant="outlined" :rules="rules.email" :error-messages="fieldErrors.email" />
        <v-text-field v-model="values.activation_code" label="Activation code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" variant="outlined" :rules="rules.activation_code" :error-messages="fieldErrors.activation_code" />
        <v-btn type="submit" color="primary" block size="large" :loading="mutation.isPending.value">Activate account</v-btn>
      </v-form>
      <p class="footer"><RouterLink to="/login">Back to sign in</RouterLink></p>
    </v-card>
  </main>
</template>

<style scoped>
.auth-page { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #0c0d20; }
.auth-card { width: 100%; max-width: 500px; padding: clamp(24px, 6vw, 44px); background: #16183b; border: 1px solid #282c52; }
.activation-icon { text-align: center; margin-bottom: 16px; }
h1 { font-size: 1.8rem; line-height: 1.2; text-align: center; }
.subtitle { color: #a5a9ca; margin: 10px 0 28px; text-align: center; }
a { color: #60a5fa; text-decoration: none; font-weight: 600; }
.footer { text-align: center; color: #a5a9ca; margin-top: 24px; }
</style>
