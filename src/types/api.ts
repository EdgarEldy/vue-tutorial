/**
 * Describes the standard envelope returned by the REST API.
 * @typeParam T - The payload type stored in the `data` field.
 */
export interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
  timestamp: string
}

/**
 * Represents a backend page using the API's zero-based page numbering.
 * @typeParam T - The type of each item in the page.
 */
export interface PageResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

/**
 * Captures the documented RFC-style error details returned by the API.
 */
export interface ProblemDetail {
  type?: string
  title: string
  status: number
  detail: string
  instance: string
  fieldErrors?: Record<string, string>
}

/**
 * Limits normalized request errors to the eight UI behaviors documented by the API contract.
 */
export type AppErrorKind =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BUSINESS_RULE'
  | 'SERVER'
  | 'NETWORK'

/**
 * Provides a single error shape so UI layers can branch on a stable semantic kind.
 */
export class AppError extends Error {
  readonly kind: AppErrorKind
  readonly status: number
  readonly fieldErrors?: Record<string, string>

  /**
   * Builds a normalized error while preserving the original cause for diagnostics.
   * @param kind - The semantic error category from the API contract.
   * @param status - The HTTP status, or `0` when no response was received.
   * @param message - A safe message suitable for an inline UI error.
   * @param fieldErrors - Optional backend field-level validation messages.
   * @param cause - The original failure, when one is available.
   * @returns A normalized application error instance.
   */
  constructor(
    kind: AppErrorKind,
    status: number,
    message: string,
    fieldErrors?: Record<string, string>,
    cause?: unknown,
  ) {
    super(message, { cause })
    this.kind = kind
    this.status = status
    this.fieldErrors = fieldErrors
    this.name = 'AppError'
  }
}
