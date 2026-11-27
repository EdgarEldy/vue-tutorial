/** Registration data, using the API's snake_case property names. */
export interface RegisterRequest {
  first_name: string
  last_name: string
  username: string
  email: string
  password: string
  confirm_password: string
}

/** Email and six-digit code used to activate a newly registered account. */
export interface ActivateAccountRequest {
  email: string
  activation_code: string
}

/** Credentials submitted to the public login endpoint. */
export interface LoginRequest {
  email: string
  password: string
}

/** Tokens and expiry metadata returned by successful authentication. */
export interface AuthResponse {
  access_token: string
  token_type: string
  refresh_token: string
  expires_in: number
}

/** Email for a password-reset request. */
export interface ForgotPasswordRequest {
  email: string
}

/** Passwords sent in the reset body; the reset token is a query parameter. */
export interface ResetPasswordRequest {
  new_password: string
  confirm_password: string
}

/** Permission representation nested inside a role returned by the user API. */
export interface PermissionResponse {
  id: number
  resource: string
  action: string
}

/** Role representation nested in the current user's response. */
export interface RoleResponse {
  id: number
  role_name: string
  permissions: PermissionResponse[]
}

/** Account data returned by registration, activation and the current-user endpoint. */
export interface UserResponse {
  id: number
  first_name: string
  last_name: string
  username: string
  email: string
  enabled: boolean
  account_locked: boolean
  roles: RoleResponse[]
}

/** Editable account fields accepted by the user update endpoint. */
export interface UpdateProfileRequest {
  username?: string
  email?: string
}
