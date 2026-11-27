import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { api, publicApi } from './axios'

let apiAuthorization: string | null = null
let publicAuthorization: string | null = null

const server = setupServer(
  http.get('*/api/v1/protected', ({ request }) => {
    apiAuthorization = request.headers.get('authorization')
    return HttpResponse.json({ ok: true })
  }),
  http.get('*/api/v1/public', ({ request }) => {
    publicAuthorization = request.headers.get('authorization')
    return HttpResponse.json({ ok: true })
  }),
)

describe('Axios authentication clients', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' })
  })

  afterAll(() => {
    server.close()
  })

  beforeEach(() => {
    window.localStorage.clear()
    window.localStorage.setItem('vue-tutorial-token', 'access-token')
    apiAuthorization = null
    publicAuthorization = null
  })

  afterEach(() => {
    server.resetHandlers()
  })

  it('adds the stored Bearer token to requests from api', async () => {
    const response = await api.get('/protected')

    expect(response.data).toEqual({ ok: true })
    expect(apiAuthorization).toBe('Bearer access-token')
  })

  it('does not add the stored Bearer token to requests from publicApi', async () => {
    const response = await publicApi.get('/public')

    expect(response.data).toEqual({ ok: true })
    expect(publicAuthorization).toBeNull()
  })
})
