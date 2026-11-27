import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { decodeJwt, type JwtClaims } from '@/utils/jwt'

const TOKEN_STORAGE_KEY = 'vue-tutorial-token'

/**
 * Determines whether the decoded access token has passed its Unix-seconds expiration.
 * @param claims - The decoded JWT payload to inspect.
 * @returns Whether a known expiration is at or before the current time.
 */
function isExpired(claims: JwtClaims): boolean {
  return typeof claims.exp === 'number' && claims.exp <= Math.floor(Date.now() / 1000)
}

/**
 * Owns the client session and exposes the claims used by navigation and RBAC checks.
 */
export const useAuthStore = defineStore('auth', () => {
  // ref() keeps the token reactive so authentication state updates trigger Vue renders.
  const token = ref<string | null>(null)
  const claims = ref<JwtClaims | null>(null)

  // computed() derives claims-based values and recalculates only when session state changes.
  const roles = computed(() => claims.value?.roles ?? [])
  const permissions = computed(() => claims.value?.permissions ?? [])
  const isAuthenticated = computed(
    () => token.value !== null && claims.value !== null && !isExpired(claims.value),
  )
  const isAdmin = computed(() => roles.value.includes('ADMIN'))

  /**
   * Decodes and persists a valid access token for subsequent API calls and page reloads.
   * @param accessToken - The JWT returned by the authentication endpoint.
   * @returns Nothing; invalid or expired input clears the current session.
   */
  function setToken(accessToken: string): void {
    const decodedClaims = decodeJwt(accessToken)
    if (!decodedClaims || isExpired(decodedClaims)) {
      clearToken()
      return
    }

    token.value = accessToken
    claims.value = decodedClaims
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, accessToken)
      }
    } catch {
      // In-memory authentication remains usable when browser storage is restricted.
    }
  }

  /**
   * Removes persisted credentials and resets all reactive session claims.
   * @returns Nothing; the store becomes unauthenticated even when storage is unavailable.
   */
  function clearToken(): void {
    token.value = null
    claims.value = null
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    } catch {
      // Clearing reactive state still prevents this page from using a stale credential.
    }
  }

  /**
   * Restores a still-valid session from the single documented localStorage key.
   * @returns Nothing; absent, malformed or expired stored credentials leave a clean session.
   */
  function restoreSession(): void {
    let storedToken: string | null = null
    try {
      if (typeof window !== 'undefined') {
        storedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY)
      }
    } catch {
      clearToken()
      return
    }

    if (storedToken) setToken(storedToken)
    else clearToken()
  }

  /**
   * Checks whether the current JWT grants a named role.
   * @param role - The uppercase role name to check.
   * @returns Whether the role is present in the decoded claims.
   */
  function hasRole(role: string): boolean {
    return roles.value.includes(role)
  }

  /**
   * Checks whether the current JWT grants a named resource permission.
   * @param permission - The RESOURCE:ACTION permission string to check.
   * @returns Whether the permission is present in the decoded claims.
   */
  function hasPermission(permission: string): boolean {
    return permissions.value.includes(permission)
  }

  return {
    token,
    claims,
    roles,
    permissions,
    isAuthenticated,
    isAdmin,
    setToken,
    clearToken,
    restoreSession,
    hasRole,
    hasPermission,
  }
})
