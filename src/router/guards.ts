import type { NavigationGuardReturn, RouteLocationNormalized } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

type AccessGuard = (
  to: Pick<RouteLocationNormalized, 'fullPath'>,
  from: Pick<RouteLocationNormalized, 'fullPath'>,
) => NavigationGuardReturn | Promise<NavigationGuardReturn>

/**
 * Redirects unauthenticated navigation to the future login route with the requested URL.
 * @param to - The route the visitor attempted to open.
 * @param from - The route the visitor is navigating away from.
 * @returns `true` for a valid session, otherwise a login location preserving returnUrl.
 */
export const authenticated: AccessGuard = (to) => {
  const authStore = useAuthStore()
  // Router navigation starts before App.vue mounts, so restore storage once before the first auth check.
  if (authStore.token === null) authStore.restoreSession()
  if (authStore.isAuthenticated) return true

  return {
    path: '/login',
    query: { returnUrl: to.fullPath },
  }
}

/**
 * Creates a guard that conceals routes requiring a role the current user lacks.
 * @param roleName - The uppercase role required by the target route.
 * @returns A navigation guard that allows matching claims or redirects to not-found.
 */
export function role(roleName: string): AccessGuard {
  return () => {
    const authStore = useAuthStore()
    // Redirecting to not-found avoids exposing the existence of an unauthorized admin route.
    return authStore.hasRole(roleName) ? true : { name: 'not-found' }
  }
}

/**
 * Creates a guard that conceals routes requiring a permission the current user lacks.
 * @param permissionName - The RESOURCE:ACTION permission required by the route.
 * @returns A navigation guard that allows matching claims or redirects to not-found.
 */
export function permission(permissionName: string): AccessGuard {
  return () => {
    const authStore = useAuthStore()
    return authStore.hasPermission(permissionName) ? true : { name: 'not-found' }
  }
}
