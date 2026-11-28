import { describe, expect, it } from 'vitest'
import { AppError } from '@/types/api'
import { mapApiError } from './errorMapper'

describe('mapApiError', () => {
  it.each([
    [400, 'VALIDATION'],
    [401, 'UNAUTHENTICATED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [422, 'BUSINESS_RULE'],
    [500, 'SERVER'],
  ] as const)('maps HTTP %i to %s', (status, kind) => {
    const mapped = mapApiError({
      isAxiosError: true,
      response: {
        status,
        data: { title: 'Request failed', status, detail: 'The backend rejected the request.' },
      },
    })

    expect(mapped).toBeInstanceOf(AppError)
    expect(mapped.kind).toBe(kind)
    expect(mapped.status).toBe(status)
    expect(mapped.message).toBe(
      status === 500
        ? 'An unexpected server error occurred. Please try again.'
        : 'The backend rejected the request.',
    )
  })

  it('does not expose server titles or unstructured messages', () => {
    for (const data of [{ title: 'secret title' }, { message: 'secret message' }]) {
      const mapped = mapApiError({ isAxiosError: true, response: { status: 503, data } })
      expect(mapped.message).toBe('An unexpected server error occurred. Please try again.')
    }
  })

  it('maps a missing HTTP response to the NETWORK kind', () => {
    const mapped = mapApiError({ isAxiosError: true, message: 'Network Error' })

    expect(mapped.kind).toBe('NETWORK')
    expect(mapped.status).toBe(0)
    expect(mapped.message).toBe('Unable to connect. Please try again.')
  })

  it('preserves string field errors from a validation response', () => {
    const mapped = mapApiError({
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          title: 'Validation failed',
          status: 400,
          detail: 'Correct the highlighted fields.',
          fieldErrors: { email: 'Enter a valid email.', password: 42 },
        },
      },
    })

    expect(mapped.fieldErrors).toEqual({ email: 'Enter a valid email.' })
  })

  it('uses the API message when no ProblemDetail detail is present', () => {
    const mapped = mapApiError({
      isAxiosError: true,
      response: {
        status: 409,
        data: { message: 'This record was changed by another user.' },
      },
    })

    expect(mapped.message).toBe('This record was changed by another user.')
  })
})
