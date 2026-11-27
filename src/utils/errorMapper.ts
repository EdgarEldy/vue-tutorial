import axios from 'axios'
import { AppError, type AppErrorKind, type ProblemDetail } from '@/types/api'

/**
 * Narrows unknown transport payloads before reading API error fields.
 * @param value - The potential JSON object to inspect.
 * @returns Whether the supplied value is a plain record-like object.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Extracts documented problem fields from either a direct object or API envelope.
 * @param payload - The response body received from Axios.
 * @returns The usable problem details, or `null` when the shape is unrecognized.
 */
function extractProblemDetail(payload: unknown): Partial<ProblemDetail> | null {
  if (!isRecord(payload)) return null
  const candidate = isRecord(payload.data) ? payload.data : payload
  const details: Partial<ProblemDetail> = {}

  if (typeof candidate.type === 'string') details.type = candidate.type
  if (typeof candidate.title === 'string') details.title = candidate.title
  if (typeof candidate.status === 'number') details.status = candidate.status
  if (typeof candidate.detail === 'string') details.detail = candidate.detail
  if (typeof candidate.instance === 'string') details.instance = candidate.instance
  if (isRecord(candidate.fieldErrors)) {
    const fieldErrors = Object.fromEntries(
      Object.entries(candidate.fieldErrors).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    )
    details.fieldErrors = fieldErrors
  }

  return Object.keys(details).length > 0 ? details : null
}

/**
 * Converts HTTP and network failures into the semantic errors consumed by UI states.
 * @param error - Any value thrown by Axios or application code.
 * @returns A normalized AppError with a contract-defined kind and safe message.
 */
export function mapApiError(error: unknown): AppError {
  if (error instanceof AppError) return error

  const isAxiosError = axios.isAxiosError<unknown>(error)
  const response = isAxiosError ? error.response : undefined
  const problem = extractProblemDetail(response?.data)
  const status = response?.status ?? problem?.status ?? 0
  const kind = mapStatusToKind(status)
  const message = getErrorMessage(problem, response?.data, error, kind)

  return new AppError(kind, status, message, problem?.fieldErrors, error)
}

/**
 * Maps each contract status to its stable application error category.
 * @param status - The HTTP status code, or zero when no response exists.
 * @returns The corresponding AppError kind.
 */
function mapStatusToKind(status: number): AppErrorKind {
  switch (status) {
    case 0:
      return 'NETWORK'
    case 400:
      return 'VALIDATION'
    case 401:
      return 'UNAUTHENTICATED'
    case 403:
      return 'FORBIDDEN'
    case 404:
      return 'NOT_FOUND'
    case 409:
      return 'CONFLICT'
    case 422:
      return 'BUSINESS_RULE'
    default:
      return status >= 500 ? 'SERVER' : 'SERVER'
  }
}

/**
 * Selects the most useful backend or transport message without exposing arbitrary objects.
 * @param problem - Extracted structured error details, if present.
 * @param payload - The raw response body, when a response was received.
 * @param error - The original failure.
 * @param kind - The semantic error category used to choose a network fallback.
 * @returns A human-readable message suitable for an alert or form.
 */
function getErrorMessage(
  problem: Partial<ProblemDetail> | null,
  payload: unknown,
  error: unknown,
  kind: AppErrorKind,
): string {
  // Server and network details can disclose internals and are not actionable to the user.
  if (kind === 'NETWORK') return 'Unable to connect. Please try again.'
  if (kind === 'SERVER') return 'An unexpected server error occurred. Please try again.'
  if (problem?.detail) return problem.detail
  if (problem?.title) return problem.title
  if (isRecord(payload) && typeof payload.message === 'string') return payload.message
  if (error instanceof Error && error.message) return error.message
  return 'The request could not be completed.'
}
