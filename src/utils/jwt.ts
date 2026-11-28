/**
 * Contains only JWT claims consumed by client-side authentication and access checks.
 */
export interface JwtClaims {
  sub: string
  roles: string[]
  permissions: string[]
  exp: number
  jti: string
}

/**
 * Checks that an unknown JSON value is a non-null object rather than an array.
 * @param value - The decoded JSON value to inspect.
 * @returns Whether the value can be read as a claims object.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Decodes the payload of a JWT for client-side display and access decisions.
 * This intentionally does not verify the signature; authorization remains a server responsibility.
 * @param token - The compact JWT string returned by the authentication API.
 * @returns Validated claims, or `null` when the token cannot be decoded safely.
 */
export function decodeJwt(token: string): JwtClaims | null {
  try {
    const segments = token.split('.')
    if (segments.length !== 3 || !segments[1]) return null

    // JWT payloads use base64url rather than standard base64 and may omit padding.
    const normalizedPayload = segments[1].replace(/-/g, '+').replace(/_/g, '/')
    const paddedPayload = normalizedPayload.padEnd(
      normalizedPayload.length + ((4 - (normalizedPayload.length % 4)) % 4),
      '=',
    )
    const binaryPayload = atob(paddedPayload)
    const bytes = Uint8Array.from(binaryPayload, (character) => character.charCodeAt(0))
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (!isRecord(parsed)) return null

    const roles = parsed.roles ?? []
    const permissions = parsed.permissions ?? []
    if (!Array.isArray(roles) || !Array.isArray(permissions)) return null

    const roleNames = roles.filter((role: unknown): role is string => typeof role === 'string')
    const permissionNames = permissions.filter(
      (permission: unknown): permission is string => typeof permission === 'string',
    )
    if (roleNames.length !== roles.length || permissionNames.length !== permissions.length) return null

    if (typeof parsed.exp !== 'number') return null
    // Session-scoped caches and mutations require a real token identifier.
    if (typeof parsed.sub !== 'string' || typeof parsed.jti !== 'string' || !parsed.jti.trim()) return null

    return {
      sub: parsed.sub,
      roles: roleNames,
      permissions: permissionNames,
      exp: parsed.exp,
      jti: parsed.jti,
    }
  } catch {
    return null
  }
}
