import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useAuthStore } from '@/stores/auth'

/**
 * Keeps a permission check reactive when the claims or requested permission changes.
 * @param permission - A RESOURCE:ACTION name, ref, or getter from the consuming component.
 * @returns A computed boolean reflecting the current Pinia auth claims.
 */
export function useHasPermission(permission: MaybeRefOrGetter<string>) {
  const authStore = useAuthStore()
  // computed() tracks both Pinia's reactive permissions and a reactive permission argument.
  return computed(() => authStore.hasPermission(toValue(permission)))
}
