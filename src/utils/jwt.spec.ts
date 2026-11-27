import { describe, expect, it } from 'vitest'
import { decodeJwt } from './jwt'

function createToken(payload: Record<string, unknown>): string {
  const encodedPayload = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')

  return `header.${encodedPayload}.signature`
}

describe('decodeJwt', () => {
  it('decodes the identity and access claims used by the application', () => {
    const token = createToken({
      sub: 'alex',
      roles: ['ADMIN'],
      permissions: ['PRODUCT:READ'],
      exp: 2_000_000_000,
    })

    expect(decodeJwt(token)).toEqual({
      sub: 'alex',
      roles: ['ADMIN'],
      permissions: ['PRODUCT:READ'],
      exp: 2_000_000_000,
      jti: undefined,
    })
  })

  it('returns an expired claim payload for the caller to reject', () => {
    const expiredAt = Math.floor(Date.now() / 1000) - 60

    expect(decodeJwt(createToken({ sub: 'alex', roles: [], permissions: [], exp: expiredAt })))
      .toMatchObject({ sub: 'alex', exp: expiredAt })
  })

  it('returns null when the payload is malformed', () => {
    expect(decodeJwt('header.%%%not-json.signature')).toBeNull()
    expect(decodeJwt('not-a-compact-token')).toBeNull()
  })
})
