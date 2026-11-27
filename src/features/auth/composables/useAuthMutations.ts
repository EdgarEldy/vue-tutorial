import { useMutation } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as authService from '../service'
import type { ResetPasswordRequest } from '../types'

/** Reset parameters kept separate because only the passwords belong in the body. */
export interface ResetPasswordVariables {
  token: string
  request: ResetPasswordRequest
}

/**
 * Exposes login request state without navigating or changing the session implicitly.
 * @returns A Vue Query mutation whose caller handles the token and inline errors.
 */
export function useLoginMutation() {
  // useMutation exposes reactive pending and error state for each form submission.
  return useMutation({ mutationFn: authService.login, gcTime: 0 })
}

/**
 * Exposes registration state so the form can handle validation and activation navigation.
 * @returns A Vue Query mutation for creating a disabled account.
 */
export function useRegisterMutation() {
  return useMutation({ mutationFn: authService.register, gcTime: 0 })
}

/**
 * Exposes activation state for the email and one-time-code form.
 * @returns A Vue Query mutation for activating an account.
 */
export function useActivateAccountMutation() {
  return useMutation({ mutationFn: authService.activateAccount, gcTime: 0 })
}

/**
 * Signs out through the store so local cleanup also happens when the request fails.
 * @returns A Vue Query mutation for ending the current session.
 */
export function useLogoutMutation() {
  const authStore = useAuthStore()
  return useMutation({ mutationFn: () => authStore.logout() })
}

/**
 * Exposes password-reset request state without distinguishing unknown email addresses.
 * @returns A Vue Query mutation for requesting a reset link.
 */
export function useForgotPasswordMutation() {
  return useMutation({ mutationFn: authService.forgotPassword })
}

/**
 * Adapts the reset operation's two arguments to Vue Query's single variables object.
 * @returns A Vue Query mutation for submitting the reset token and new passwords.
 */
export function useResetPasswordMutation() {
  return useMutation({
    gcTime: 0,
    mutationFn: ({ token, request }: ResetPasswordVariables) =>
      authService.resetPassword(token, request),
  })
}

/**
 * Allows an explicit current-user verification without storing server data in Pinia.
 * @returns A Vue Query mutation for requesting the current account.
 */
export function useMeMutation() {
  return useMutation({ mutationFn: authService.me })
}
