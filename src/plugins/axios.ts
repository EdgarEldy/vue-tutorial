import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { getActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { mapApiError } from '@/utils/errorMapper'
import { useSnackbar } from '@/composables/useSnackbar'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1'
const requestSessions = new WeakMap<InternalAxiosRequestConfig, string | null>()

/**
 * Adds the access token to requests from the authenticated API client.
 * @param config - Axios's normalized outgoing request configuration.
 * @returns The same configuration with an Authorization header when a token exists.
 */
function addBearerToken(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
  // The store is authoritative after restoration, even if localStorage cannot be written.
  const pinia = getActivePinia()
  if (!pinia) {
    requestSessions.set(config, null)
    return config
  }
  const authStore = useAuthStore(pinia)
  authStore.restoreSession()
  const token = authStore.isAuthenticated ? authStore.token : null
  requestSessions.set(config, token)
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
}

/**
 * Records the session at dispatch without adding credentials to public requests.
 * @param config - Axios's normalized outgoing request configuration.
 * @returns The unchanged public request configuration.
 */
function recordPublicSession(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
  const pinia = getActivePinia()
  requestSessions.set(config, pinia ? useAuthStore(pinia).token : null)
  return config
}

/**
 * Detects the documented public login request, whose 401 must remain an inline form error.
 * @param error - The rejected Axios request error.
 * @returns Whether this is a POST to the login endpoint.
 */
function isLoginRequest(error: AxiosError<unknown>): boolean {
  const requestUrl = error.config?.url ?? ''
  return error.config?.method?.toLowerCase() === 'post' && requestUrl.endsWith('/auth/login')
}

/**
 * Clears a rejected session and redirects to login while preserving the current route.
 * @param error - The rejected Axios request error.
 * @returns A promise that settles after the redirect, or immediately for other failures.
 */
async function redirectAfterUnauthenticated(error: AxiosError<unknown>): Promise<void> {
  if (isLoginRequest(error)) return

  // Dynamic imports defer the router/store cycle until the app has finished bootstrapping.
  const [{ useAuthStore }, { router }] = await Promise.all([
    import('@/stores/auth'),
    import('@/router'),
  ])
  const authStore = useAuthStore()
  if (error.config && requestSessions.has(error.config) &&
      requestSessions.get(error.config) !== authStore.token) return
  authStore.clearToken()
  const returnUrl = router.currentRoute.value.fullPath
  await router.push({ path: '/login', query: { returnUrl } })
}

/**
 * Converts transport rejections into AppError instances before feature code receives them.
 * @param error - The rejected Axios request error.
 * @returns A rejected promise containing a normalized AppError.
 */
async function rejectAsAppError(error: AxiosError<unknown>): Promise<never> {
  const appError = mapApiError(error)
  if (appError.kind === 'FORBIDDEN') {
    useSnackbar().show('Access denied', 'error')
  }
  if (appError.kind === 'UNAUTHENTICATED') {
    try {
      await redirectAfterUnauthenticated(error)
    } catch {
      // Navigation failures must not replace the normalized API error seen by the caller.
    }
  }
  throw appError
}

/**
 * Authenticated HTTP client for protected API resources.
 */
export const api = axios.create({ baseURL })

/**
 * Public HTTP client for endpoints that must never inherit an access token.
 */
export const publicApi = axios.create({ baseURL })

// Axios request interceptors run before each request, so the current session is used.
// Capture the session before a caller can synchronously clear or replace it.
api.interceptors.request.use(addBearerToken, undefined, { synchronous: true })
publicApi.interceptors.request.use(recordPublicSession)

// Both clients normalize errors, while only the protected client receives auth headers.
api.interceptors.response.use((response) => response, rejectAsAppError)
publicApi.interceptors.response.use((response) => response, rejectAsAppError)
