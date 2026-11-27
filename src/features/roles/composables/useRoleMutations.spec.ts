import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/vue'
import { defineComponent, h } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as service from '../service'
import { useCreateRoleMutation, useDeleteRoleMutation, useUpdateRoleMutation, useUpdateRolePermissionsMutation } from './useRoleMutations'

const role = { id: 12, role_name: 'OPERATORS', permissions: [] }
const token = (jti: string) => `header.${btoa(JSON.stringify({ sub: 'alex', jti, roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token('first'))
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  let hooks: {
    create: ReturnType<typeof useCreateRoleMutation>
    update: ReturnType<typeof useUpdateRoleMutation>
    remove: ReturnType<typeof useDeleteRoleMutation>
    permissions: ReturnType<typeof useUpdateRolePermissionsMutation>
  } | undefined
  const Harness = defineComponent({
    setup() {
      hooks = { create: useCreateRoleMutation(), update: useUpdateRoleMutation(), remove: useDeleteRoleMutation(), permissions: useUpdateRolePermissionsMutation() }
      return () => h('div')
    },
  })
  render(Harness, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: client }]] } })
  if (!hooks) throw new Error('Hooks were not mounted')
  return { hooks, client }
}

describe('role mutations', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('passes arguments to every operation and invalidates related session caches', async () => {
    const create = vi.spyOn(service, 'create').mockResolvedValue(role)
    const update = vi.spyOn(service, 'update').mockResolvedValue(role)
    const remove = vi.spyOn(service, 'delete').mockResolvedValue()
    const permissions = vi.spyOn(service, 'updatePermissions').mockResolvedValue(role)
    const { hooks, client } = setup()
    const keys = [['roles', 'first', 'list'], ['users', 'first', 'list'], ['auth', 'me', 'first']]
    keys.forEach(key => client.setQueryData(key, []))
    await hooks.create.mutateAsync({ role_name: 'OPERATORS' })
    expect(create.mock.calls[0]?.[0]).toEqual({ role_name: 'OPERATORS' })
    keys.forEach(key => expect(client.getQueryState(key)?.isInvalidated).toBe(true))
    await hooks.update.mutateAsync({ id: 12, request: { role_name: 'NEW' } })
    await hooks.remove.mutateAsync(12)
    await hooks.permissions.mutateAsync({ id: 12, request: { add: [2], remove: [1] } })
    expect(update).toHaveBeenCalledWith(12, { role_name: 'NEW' })
    expect(remove.mock.calls[0]?.[0]).toBe(12)
    expect(permissions).toHaveBeenCalledWith(12, { add: [2], remove: [1] })
  })

  it('does not invalidate a replacement session when an old request finishes', async () => {
    let release: ((value: typeof role) => void) | undefined
    vi.spyOn(service, 'create').mockImplementation(() => new Promise(resolve => { release = resolve }))
    const { hooks, client } = setup()
    client.setQueryData(['roles', 'second', 'list'], [])
    const pending = hooks.create.mutateAsync({ role_name: 'OPERATORS' })
    await vi.waitFor(() => expect(release).toBeDefined())
    useAuthStore().setToken(token('second'))
    release?.(role)
    await pending
    expect(client.getQueryState(['roles', 'second', 'list'])?.isInvalidated).toBe(false)
  })
})
