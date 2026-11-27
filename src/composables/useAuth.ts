import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'

type AuthStore = ReturnType<typeof useAuthStore>
type AuthSlice = ReturnType<typeof storeToRefs<AuthStore>> & Pick<
  AuthStore,
  'setToken' | 'clearToken' | 'logout' | 'restoreSession' | 'hasRole' | 'hasPermission'
>

/**
 * Exposes reactive auth state alongside the store's session actions for setup components.
 * @returns Reactive token, claim and authorization values with the store's mutation methods.
 */
export function useAuth(): AuthSlice {
  const authStore = useAuthStore()
  return {
    ...storeToRefs(authStore),
    setToken: authStore.setToken,
    clearToken: authStore.clearToken,
    logout: authStore.logout,
    restoreSession: authStore.restoreSession,
    hasRole: authStore.hasRole,
    hasPermission: authStore.hasPermission,
  }
}
