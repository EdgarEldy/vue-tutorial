import type { App } from 'vue'
import { permissionDirective } from '@/directives/permission'
import { roleDirective } from '@/directives/role'

/**
 * Registers the RBAC directives globally so any feature template can use v-role and v-permission.
 * @param app - The Vue application instance being configured.
 * @returns Nothing; both directives are available to all components in the app.
 */
export function registerDirectives(app: App): void {
  app.directive('role', roleDirective)
  app.directive('permission', permissionDirective)
}
