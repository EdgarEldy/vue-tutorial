<script setup lang="ts">
import { nextTick, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { VForm } from 'vuetify/components'
import { z } from 'zod'
import { AppError } from '@/types/api'
import PasswordVisibilityToggle from '../components/PasswordVisibilityToggle.vue'
import { useRegisterMutation } from '../composables/useAuthMutations'

const schema = z.object({
  first_name: z.string().trim().min(1), last_name: z.string().trim().min(1),
  username: z.string().trim().min(3).max(50), email: z.string().email(),
  password: z.string().min(1), confirm_password: z.string().min(1),
})
type FormValues = z.infer<typeof schema>
const values = reactive<FormValues>({ first_name: '', last_name: '', username: '', email: '', password: '', confirm_password: '' })
const form = ref<VForm>()
const passwordVisible = ref(false)
const confirmPasswordVisible = ref(false)
const fieldErrors = ref<Record<string, string>>({})
const errorMessage = ref('')
const mutation = useRegisterMutation()
const router = useRouter()
const rules = {
  first_name: [(v: string) => schema.shape.first_name.safeParse(v).success || 'First name is required'],
  last_name: [(v: string) => schema.shape.last_name.safeParse(v).success || 'Last name is required'],
  username: [(v: string) => schema.shape.username.safeParse(v).success || 'Username must be 3 to 50 characters'],
  email: [(v: string) => schema.shape.email.safeParse(v).success || 'Enter a valid email address'],
  password: [(v: string) => schema.shape.password.safeParse(v).success || 'Password is required'],
  // The confirmation rule reads reactive state, so it checks the current password.
  confirm_password: [(v: string) => !!v && v === values.password || 'Passwords must match'],
}

/**
 * Registers the six API fields and carries the email to the activation form.
 * @returns A promise that settles after registration or inline error handling.
 */
async function submit(): Promise<void> {
  fieldErrors.value = {}
  errorMessage.value = ''
  // Wait for Vuetify to receive cleared server errors before validating again.
  await nextTick()
  if (!(await form.value?.validate())?.valid) return
  try {
    await mutation.mutateAsync({ ...values })
    await router.push({ path: '/activate-account', query: { email: values.email } })
  } catch (error) {
    if (error instanceof AppError) {
      fieldErrors.value = error.fieldErrors ?? {}
      errorMessage.value = error.message
    } else errorMessage.value = 'Unable to create your account. Please try again.'
  } finally {
    // Release mutation variables containing the submitted passwords.
    mutation.reset()
  }
}
</script>

<template>
  <main class="auth-page">
    <v-card class="auth-card" theme="dark" variant="flat" rounded="xl">
      <div class="brand"><v-avatar color="primary" rounded="lg" size="48"><v-icon icon="mdi-cart-outline" /></v-avatar><strong>ShopAdmin</strong></div>
      <h1>Create account</h1>
      <p class="subtitle">Fill in your details to get started</p>
      <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-5">{{ errorMessage }}</v-alert>
      <v-form ref="form" @submit.prevent="submit">
        <v-text-field v-model="values.first_name" label="First name" autocomplete="given-name" variant="outlined" :rules="rules.first_name" :error-messages="fieldErrors.first_name" />
        <v-text-field v-model="values.last_name" label="Last name" autocomplete="family-name" variant="outlined" :rules="rules.last_name" :error-messages="fieldErrors.last_name" />
        <v-text-field v-model="values.email" label="Email" type="email" autocomplete="email" variant="outlined" :rules="rules.email" :error-messages="fieldErrors.email" />
        <v-text-field v-model="values.username" label="Username" autocomplete="username" variant="outlined" :rules="rules.username" :error-messages="fieldErrors.username" />
        <v-text-field v-model="values.password" label="Password" :type="passwordVisible ? 'text' : 'password'" autocomplete="new-password" variant="outlined" :rules="rules.password" :error-messages="fieldErrors.password">
          <template #append-inner>
            <PasswordVisibilityToggle :visible="passwordVisible" label="Password" @toggle="passwordVisible = !passwordVisible" />
          </template>
        </v-text-field>
        <v-text-field v-model="values.confirm_password" label="Confirm password" :type="confirmPasswordVisible ? 'text' : 'password'" autocomplete="new-password" variant="outlined" :rules="rules.confirm_password" :error-messages="fieldErrors.confirm_password">
          <template #append-inner>
            <PasswordVisibilityToggle :visible="confirmPasswordVisible" label="Confirm password" @toggle="confirmPasswordVisible = !confirmPasswordVisible" />
          </template>
        </v-text-field>
        <v-btn type="submit" color="primary" block size="large" :loading="mutation.isPending.value">Create account</v-btn>
      </v-form>
      <p class="footer">Already have an account? <RouterLink to="/login">Sign in</RouterLink></p>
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
