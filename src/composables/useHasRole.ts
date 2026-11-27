import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { useAuthStore } from '@/stores/auth'

/**
 * Keeps a role check reactive when either the auth claims or requested role changes.
 * @param role - A role name, ref, or getter supplied by the consuming setup component.
 * @returns A computed boolean that updates with the current Pinia auth claims.
 */
export function useHasRole(role: MaybeRefOrGetter<string>): ComputedRef<boolean> {
  const authStore = useAuthStore()
  // computed() tracks both Pinia's reactive roles and any reactive role argument.
  return computed(() => authStore.hasRole(toValue(role)))
}
