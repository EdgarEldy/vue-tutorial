import type { Directive } from 'vue'
import { useAuthStore } from '@/stores/auth'

/**
 * Preserves an element's location so permission-gated content can be restored in place.
 */
interface PermissionElementState {
  anchor: Comment
}

const elementStates = new WeakMap<HTMLElement, PermissionElementState>()

/**
 * Inserts or removes a permission-gated node relative to its saved comment anchor.
 * @param element - The element managed by the directive.
 * @param show - Whether the element should be present in the DOM.
 * @returns Nothing; the element is placed or removed without altering its original location.
 */
function renderPermissionElement(element: HTMLElement, show: boolean): void {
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
 * Hides or restores an element based on whether the user has its required permission.
 */
export const permissionDirective: Directive<HTMLElement, string> = {
  mounted(element, binding) {
    const anchor = document.createComment('v-permission')
    element.parentNode?.insertBefore(anchor, element)
    elementStates.set(element, { anchor })

    const authStore = useAuthStore()
    renderPermissionElement(element, authStore.hasPermission(binding.value))
  },
  updated(element, binding) {
    const authStore = useAuthStore()
    renderPermissionElement(element, authStore.hasPermission(binding.value))
  },
  beforeUnmount(element) {
    elementStates.delete(element)
  },
}
