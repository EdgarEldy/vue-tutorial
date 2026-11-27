import { shallowRef, watchEffect, type Directive, type Ref, type WatchStopHandle } from 'vue'
import { useAuthStore } from '@/stores/auth'

/**
 * Stores a comment anchor so a role-gated element can be removed and later restored in place.
 */
interface RoleElementState {
  anchor: Comment
  roles: Ref<string | string[]>
  stop: WatchStopHandle
}

const elementStates = new WeakMap<HTMLElement, RoleElementState>()

/**
 * Places an element next to its saved anchor when the user is allowed to see it.
 * @param element - The element managed by the directive.
 * @param show - Whether the element should be present in the DOM.
 * @returns Nothing; the element is inserted or removed in its original location.
 */
function renderRoleElement(element: HTMLElement, show: boolean): void {
  const state = elementStates.get(element)
  if (!state) return

  if (show) {
    const parent = state.anchor.parentNode
    if (parent && element.parentNode !== parent) {
      parent.insertBefore(element, state.anchor.nextSibling)
    }
    return
  }

  element.parentNode?.removeChild(element)
}

/**
 * Hides or restores an element based on whether the current user has at least one requested role.
 */
export const roleDirective: Directive<HTMLElement, string | string[]> = {
  mounted(element, binding) {
    const anchor = document.createComment('v-role')
    element.parentNode?.insertBefore(anchor, element)
    const authStore = useAuthStore()
    const roles = shallowRef(binding.value)
    // A directive hook is not a render effect: watch claims independently of parent updates.
    const stop = watchEffect(() => {
      const requestedRoles = Array.isArray(roles.value) ? roles.value : [roles.value]
      renderRoleElement(element, requestedRoles.some((role) => authStore.hasRole(role)))
    }, { flush: 'sync' })
    elementStates.set(element, { anchor, roles, stop })
    const requestedRoles = Array.isArray(roles.value) ? roles.value : [roles.value]
    renderRoleElement(element, requestedRoles.some((role) => authStore.hasRole(role)))
  },
  updated(element, binding) {
    const state = elementStates.get(element)
    if (!state) return
    state.roles.value = binding.value
    const requestedRoles = Array.isArray(binding.value) ? binding.value : [binding.value]
    renderRoleElement(element, requestedRoles.some((role) => useAuthStore().hasRole(role)))
  },
  beforeUnmount(element) {
    const state = elementStates.get(element)
    state?.stop()
    state?.anchor.remove()
    elementStates.delete(element)
  },
}
