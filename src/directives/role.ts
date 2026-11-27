import type { Directive } from 'vue'
import { useAuthStore } from '@/stores/auth'

/**
 * Stores a comment anchor so a role-gated element can be removed and later restored in place.
 */
interface RoleElementState {
  anchor: Comment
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
    elementStates.set(element, { anchor })

    const requestedRoles = Array.isArray(binding.value) ? binding.value : [binding.value]
    const authStore = useAuthStore()
    renderRoleElement(element, requestedRoles.some((role) => authStore.hasRole(role)))
  },
  updated(element, binding) {
    const requestedRoles = Array.isArray(binding.value) ? binding.value : [binding.value]
    const authStore = useAuthStore()
    renderRoleElement(element, requestedRoles.some((role) => authStore.hasRole(role)))
  },
  beforeUnmount(element) {
    elementStates.delete(element)
  },
}
