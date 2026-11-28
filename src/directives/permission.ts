import { ref, watchEffect, type Directive, type Ref, type WatchStopHandle } from 'vue'
import { useAuthStore } from '@/stores/auth'

/**
 * Preserves an element's location so permission-gated content can be restored in place.
 */
interface PermissionElementState {
  anchor: Comment
  permission: Ref<string>
  stop: WatchStopHandle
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
    const authStore = useAuthStore()
    const permission = ref(binding.value)
    // Watch claims directly: a store change need not rerender the host component.
    const stop = watchEffect(() => {
      renderPermissionElement(element, authStore.hasPermission(permission.value))
    }, { flush: 'sync' })
    elementStates.set(element, { anchor, permission, stop })
    renderPermissionElement(element, authStore.hasPermission(binding.value))
  },
  updated(element, binding) {
    const state = elementStates.get(element)
    if (state) state.permission.value = binding.value
  },
  beforeUnmount(element) {
    const state = elementStates.get(element)
    state?.stop()
    state?.anchor.remove()
    elementStates.delete(element)
  },
}
