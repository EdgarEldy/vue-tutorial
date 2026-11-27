import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/plugins/axios'
import { AppError } from '@/types/api'
import { decodeJwt, type JwtClaims } from '@/utils/jwt'

const TOKEN_STORAGE_KEY = 'vue-tutorial-token'
const SUPPRESS_PERSISTENT_KEY = 'vue-tutorial-suppress-persistent'
type TokenStorageMode = 'localStorage' | 'sessionStorage'

/**
 * Determines whether the decoded access token has passed its Unix-seconds expiration.
 * @param claims - The decoded JWT payload to inspect.
 * @returns Whether a known expiration is at or before the current time.
 */
function isExpired(claims: JwtClaims): boolean {
  return claims.exp <= Math.floor(Date.now() / 1000)
}

/**
 * Owns the client session and exposes the claims used by navigation and RBAC checks.
 */
export const useAuthStore = defineStore('auth', () => {
  // ref() keeps the token reactive so authentication state updates trigger Vue renders.
  const token = ref<string | null>(null)
  const claims = ref<JwtClaims | null>(null)
  const storageError = ref(false)
  let sessionInitialized = false
  let storageMode: TokenStorageMode | null = null
  let pendingRemovals: { mode: TokenStorageMode; token: string }[] = []
  let expiryTimer: ReturnType<typeof setTimeout> | undefined

  // computed() derives claims-based values and recalculates only when session state changes.
  const roles = computed(() => claims.value?.roles ?? [])
  const permissions = computed(() => claims.value?.permissions ?? [])
  const isAuthenticated = computed(
    () => token.value !== null && claims.value !== null && !isExpired(claims.value),
  )
  const isAdmin = computed(() => roles.value.includes('ADMIN'))

  /**
   * Retries failed removals without deleting a different or newly established session.
   * @returns Whether every pending credential removal succeeded or became unnecessary.
   */
  function removePendingTokens(): boolean {
    pendingRemovals = pendingRemovals.filter((entry) => {
      if (token.value === entry.token && storageMode === entry.mode) return false
      try {
        if (window[entry.mode].getItem(TOKEN_STORAGE_KEY) === entry.token) {
          window[entry.mode].removeItem(TOKEN_STORAGE_KEY)
        }
        return false
      } catch {
        console.error('Unable to remove the stored session. It may remain after reload.')
        return true
      }
    })
    return pendingRemovals.length === 0
  }

  /**
   * Decodes and stores a valid access token for subsequent API calls and page reloads.
   * @param accessToken - The JWT returned by the authentication endpoint.
   * @param remember - Whether to persist the session beyond the current browser tab.
   * @returns Whether the requested session was accepted.
   */
  function setToken(accessToken: string, remember = true): boolean {
    sessionInitialized = true
    const decodedClaims = decodeJwt(accessToken)
    if (!decodedClaims || isExpired(decodedClaims)) {
      clearToken()
      return false
    }

    if (typeof window !== 'undefined') {
      try {
        // Refuse the new account if a reload could silently restore a different one.
        window.sessionStorage.setItem(SUPPRESS_PERSISTENT_KEY, 'signed-out')
      } catch {
        storageError.value = true
        console.error('Unable to update tab session settings; the new session was not started.')
        return false
      }
    }

    const selectedMode = remember ? 'localStorage' : 'sessionStorage'
    if (remember && storageMode === 'sessionStorage' && token.value) {
      pendingRemovals.push({ mode: storageMode, token: token.value })
    }
    token.value = accessToken
    claims.value = decodedClaims
    storageMode = selectedMode
    scheduleExpiry(decodedClaims.exp)
    if (typeof window !== 'undefined') {
      let failed = false
      try {
        window[selectedMode].setItem(TOKEN_STORAGE_KEY, accessToken)
        window.sessionStorage.setItem(SUPPRESS_PERSISTENT_KEY, remember ? 'persistent' : 'temporary')
      } catch {
        failed = true
        console.error('Unable to persist the current session; stored credentials may be stale.')
      }
      if (!removePendingTokens()) failed = true
      storageError.value = failed
    }
    return true
  }

  /**
   * Removes persisted credentials and resets all reactive session claims.
   * @returns Nothing; the store becomes unauthenticated even when storage is unavailable.
   */
  function clearToken(): void {
    sessionInitialized = true
    if (expiryTimer !== undefined) clearTimeout(expiryTimer)
    expiryTimer = undefined
    const previousToken = token.value
    const previousMode = storageMode
    token.value = null
    claims.value = null
    storageMode = null
    if (typeof window !== 'undefined') {
      if (previousToken && previousMode) {
        pendingRemovals.push({ mode: previousMode, token: previousToken })
      }
      let failed = !removePendingTokens()
      try {
        // Do not fall back to another tab's persistent account after this tab signs out.
        window.sessionStorage.setItem(SUPPRESS_PERSISTENT_KEY, 'signed-out')
      } catch {
        failed = true
        console.error('Unable to prevent persistent session restoration in this tab.')
      }
      storageError.value = failed
    }
  }

  /**
   * Starts token blacklisting and immediately clears the local session without touching replacements.
   * @returns A promise that settles when the bounded logout request finishes.
   */
  async function logout(): Promise<void> {
    if (!token.value) {
      clearToken()
      return
    }
    const request = api.post('/auth/logout', undefined, { timeout: 10_000 })
    clearToken()
    try {
      await request
    } catch {
      console.error('Unable to revoke the session on the server.')
    }
  }

  /**
   * Restores a still-valid session from tab-scoped or persistent browser storage.
   * @returns Nothing; absent, malformed or expired stored credentials leave a clean session.
   */
  function restoreSession(): void {
    // A prior in-memory decision is authoritative even when storage writes failed.
    if (sessionInitialized) return
    sessionInitialized = true
    let storedToken: string | null = null
    let remember = true
    try {
      if (typeof window !== 'undefined') {
        const mode = window.sessionStorage.getItem(SUPPRESS_PERSISTENT_KEY)
        if (mode === 'signed-out') return
        if (mode !== 'persistent') storedToken = window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
        if (storedToken) remember = false
        else if (mode !== 'temporary' && mode !== '1') {
          storedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY)
        }
      }
    } catch {
      console.error('Unable to read the stored session.')
      clearToken()
      storageError.value = true
      return
    }

    if (storedToken) {
      token.value = storedToken
      storageMode = remember ? 'localStorage' : 'sessionStorage'
      setToken(storedToken, remember)
      if (!claims.value) {
        token.value = null
        storageMode = null
      }
    }
  }

  /**
   * Verifies a restored session and discards it when the bounded request fails.
   * @returns The verification outcome so the app can explain unavailable requests.
   */
  async function verifyRestoredSession(): Promise<'valid' | 'unauthenticated' | 'unavailable'> {
    restoreSession()
    const restoredToken = token.value
    if (!restoredToken) return 'valid'

    try {
      await api.get('/auth/me', { timeout: 10_000 })
      return 'valid'
    } catch (error) {
      if (token.value !== restoredToken) {
        if (token.value !== null) return 'valid'
        return error instanceof AppError && error.kind === 'UNAUTHENTICATED'
          ? 'unauthenticated'
          : 'valid'
      }
      clearToken()
      if (error instanceof AppError && error.kind === 'UNAUTHENTICATED') return 'unauthenticated'
      return 'unavailable'
    }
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

  /**
   * Invalidates cached computed state at expiration, including for long-lived JWTs.
   * @param expiry - Expiration as Unix seconds.
   * @returns Nothing; the timer is replaced when the session changes.
   */
  function scheduleExpiry(expiry: number): void {
    if (expiryTimer !== undefined) clearTimeout(expiryTimer)
    const remaining = expiry * 1000 - Date.now()
    // Browsers clamp timeouts above a signed 32-bit integer; reschedule long sessions.
    expiryTimer = setTimeout(() => {
      if (Date.now() >= expiry * 1000) clearToken()
      else scheduleExpiry(expiry)
    }, Math.min(Math.max(remaining, 0), 2_147_483_647))
  }

  return {
    token,
    claims,
    storageError,
    roles,
    permissions,
    isAuthenticated,
    isAdmin,
    setToken,
    clearToken,
    logout,
    restoreSession,
    verifyRestoredSession,
    hasRole,
    hasPermission,
  }
})
