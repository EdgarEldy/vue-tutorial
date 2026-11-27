import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { mapApiError } from '@/utils/errorMapper'

const TOKEN_STORAGE_KEY = 'vue-tutorial-token'
const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

/**
 * Reads the persisted access token without coupling the transport plugin to Pinia startup.
 * @returns The stored token, or `null` when storage is unavailable or empty.
 */
function readStoredToken(): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

/**
 * Adds the access token to requests from the authenticated API client.
 * @param config - Axios's normalized outgoing request configuration.
 * @returns The same configuration with an Authorization header when a token exists.
 */
function addBearerToken(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
  const token = readStoredToken()
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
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
  useAuthStore().clearToken()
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

// Axios request interceptors run before each request, so the latest stored token is used.
api.interceptors.request.use(addBearerToken)

// Both clients normalize errors, while only the protected client receives auth headers.
api.interceptors.response.use((response) => response, rejectAsAppError)
publicApi.interceptors.response.use((response) => response, rejectAsAppError)
