import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/vue'
import { defineComponent, h } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as service from '../service'
import { useCreatePermissionMutation, useDeletePermissionMutation } from './usePermissionMutations'

const permission = { id: 12, resource: 'PRODUCT', action: 'READ' }
const token = (jti: string) => `header.${btoa(JSON.stringify({ sub: 'alex', jti, roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token('first'))
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  let hooks: { create: ReturnType<typeof useCreatePermissionMutation>; remove: ReturnType<typeof useDeletePermissionMutation> } | undefined
  const Harness = defineComponent({
    setup() {
      hooks = { create: useCreatePermissionMutation(), remove: useDeletePermissionMutation() }
      return () => h('div')
    },
  })
  render(Harness, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: client }]] } })
  if (!hooks) throw new Error('Hooks were not mounted')
  return { hooks, client }
}

describe('permission mutations', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('passes arguments to both operations and invalidates related session caches', async () => {
    const create = vi.spyOn(service, 'create').mockResolvedValue(permission)
    const remove = vi.spyOn(service, 'delete').mockResolvedValue()
    const { hooks, client } = setup()
    const keys = [['permissions', 'first', 'list'], ['roles', 'first', 'list'], ['users', 'first', 'list'], ['auth', 'me', 'first']]
    keys.forEach(key => client.setQueryData(key, []))
    await hooks.create.mutateAsync({ resource: 'PRODUCT', action: 'READ' })
    expect(create.mock.calls[0]?.[0]).toEqual({ resource: 'PRODUCT', action: 'READ' })
    keys.forEach(key => expect(client.getQueryState(key)?.isInvalidated).toBe(true))
    await hooks.remove.mutateAsync(12)
    expect(remove.mock.calls[0]?.[0]).toBe(12)
  })

  it('does not invalidate a replacement session when an old request finishes', async () => {
    let release: ((value: typeof permission) => void) | undefined
    vi.spyOn(service, 'create').mockImplementation(() => new Promise(resolve => { release = resolve }))
    const { hooks, client } = setup()
    client.setQueryData(['permissions', 'second', 'list'], [])
    const pending = hooks.create.mutateAsync({ resource: 'PRODUCT', action: 'READ' })
    await vi.waitFor(() => expect(release).toBeDefined())
    useAuthStore().setToken(token('second'))
    release?.(permission)
    await pending
    expect(client.getQueryState(['permissions', 'second', 'list'])?.isInvalidated).toBe(false)
  })
})
