import { api, publicApi } from '@/plugins/axios'
import type { ApiResponse } from '@/types/api'
import type {
  ActivateAccountRequest,
  AuthResponse,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterRequest,
  ResetPasswordRequest,
  UpdateProfileRequest,
  UserResponse,
} from './types'

/**
 * Authenticates without attaching a previous session to the public request.
 * @param request - The email and password supplied by the user.
 * @returns The unwrapped authentication response.
 */
export async function login(request: LoginRequest): Promise<AuthResponse> {
  const response = await publicApi.post<ApiResponse<AuthResponse>>('/auth/login', request)
  return response.data.data
}

/**
 * Creates a disabled account and requests the activation code by email.
 * @param request - The registration fields required by the API.
 * @returns The unwrapped newly created account.
 */
export async function register(request: RegisterRequest): Promise<UserResponse> {
  const response = await publicApi.post<ApiResponse<UserResponse>>('/auth/register', request)
  return response.data.data
}

/**
 * Activates an account using the code delivered after registration.
 * @param request - The email and six-digit activation code.
 * @returns The unwrapped activated account.
 */
export async function activateAccount(request: ActivateAccountRequest): Promise<UserResponse> {
  const response = await publicApi.post<ApiResponse<UserResponse>>('/auth/activate-account', request)
  return response.data.data
}

/**
 * Requests server-side invalidation of the current bearer token.
 * @returns A promise that resolves when the server accepts the logout.
 */
export async function logout(): Promise<void> {
  await api.post('/auth/logout')
}

/**
 * Requests a password reset without revealing whether the email is registered.
 * @param request - The email address to submit.
 * @returns A promise that resolves after the public request completes.
 */
export async function forgotPassword(request: ForgotPasswordRequest): Promise<void> {
  await publicApi.post('/auth/forgot-password', request)
}

/**
 * Resets a password with the token in the query string, as required by the API.
 * @param token - The reset token from the link.
 * @param request - The new password and its confirmation.
 * @returns A promise that resolves after the password has been reset.
 */
export async function resetPassword(token: string, request: ResetPasswordRequest): Promise<void> {
  await publicApi.post('/auth/reset-password', request, { params: { token } })
}

/**
 * Fetches account details using the current bearer token.
 * @returns The unwrapped account; authorization claims still come from the JWT.
 */
export async function me(): Promise<UserResponse> {
  const response = await api.get<ApiResponse<UserResponse>>('/auth/me')
  return response.data.data
}

/**
 * Updates the current account through the documented authenticated user endpoint.
 * @param id - The current account identifier returned by the me endpoint.
 * @param request - The editable account fields.
 * @returns The unwrapped updated account.
 */
export async function updateProfile(id: number, request: UpdateProfileRequest): Promise<UserResponse> {
  const response = await api.put<ApiResponse<UserResponse>>(`/users/${id}`, request)
  return response.data.data
}
