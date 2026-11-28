import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/vue'
import { defineComponent, h } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as service from '../service'
import { useDeleteUserMutation, useLockUserMutation, useUnlockUserMutation, useUpdateUserMutation, useUpdateUserRolesMutation } from './useUserMutations'

const user = { id: 12, first_name: 'Alex', last_name: 'Lee', username: 'alex', email: 'alex@example.com', enabled: true, account_locked: false, roles: [] }
const token = (jti: string) => `header.${btoa(JSON.stringify({ sub: 'alex', jti, roles: ['ADMIN'], permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`
function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token('first'))
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  let hooks: {
    update: ReturnType<typeof useUpdateUserMutation>
    remove: ReturnType<typeof useDeleteUserMutation>
    lock: ReturnType<typeof useLockUserMutation>
    unlock: ReturnType<typeof useUnlockUserMutation>
    roles: ReturnType<typeof useUpdateUserRolesMutation>
  } | undefined
  const Harness = defineComponent({
    setup() {
      hooks = { update: useUpdateUserMutation(), remove: useDeleteUserMutation(), lock: useLockUserMutation(), unlock: useUnlockUserMutation(), roles: useUpdateUserRolesMutation() }
      return () => h('div')
    },
  })
  render(Harness, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: client }]] } })
  if (!hooks) throw new Error('Hooks were not mounted')
  return { hooks, client }
}

describe('user mutations', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('passes arguments to every operation and invalidates related session caches', async () => {
    const update = vi.spyOn(service, 'update').mockResolvedValue(user)
    const remove = vi.spyOn(service, 'delete').mockResolvedValue()
    const lock = vi.spyOn(service, 'lock').mockResolvedValue(user)
    const unlock = vi.spyOn(service, 'unlock').mockResolvedValue(user)
    const roles = vi.spyOn(service, 'updateRoles').mockResolvedValue(user)
    const { hooks, client } = setup()
    client.setQueryData(['users', 'first', 'list'], [])
    client.setQueryData(['auth', 'me', 'first'], user)
    await hooks.update.mutateAsync({ id: 12, request: { username: 'new' } })
    expect(update).toHaveBeenCalledWith(12, { username: 'new' })
    expect(client.getQueryState(['users', 'first', 'list'])?.isInvalidated).toBe(true)
    expect(client.getQueryState(['auth', 'me', 'first'])?.isInvalidated).toBe(true)
    await hooks.remove.mutateAsync(12)
    await hooks.lock.mutateAsync(12)
    await hooks.unlock.mutateAsync(12)
    await hooks.roles.mutateAsync({ id: 12, request: { add: [2], remove: [1] } })
    expect(remove.mock.calls[0]?.[0]).toBe(12)
    expect(lock.mock.calls[0]?.[0]).toBe(12)
    expect(unlock.mock.calls[0]?.[0]).toBe(12)
    expect(roles).toHaveBeenCalledWith(12, { add: [2], remove: [1] })
  })

  it('does not invalidate a replacement session when an old request finishes', async () => {
    let release: ((value: typeof user) => void) | undefined
    vi.spyOn(service, 'lock').mockImplementation(() => new Promise(resolve => { release = resolve }))
    const { hooks, client } = setup()
    client.setQueryData(['users', 'second', 'list'], [])
    const pending = hooks.lock.mutateAsync(12)
    await vi.waitFor(() => expect(release).toBeDefined())
    useAuthStore().setToken(token('second'))
    release?.(user)
    await pending
    expect(client.getQueryState(['users', 'second', 'list'])?.isInvalidated).toBe(false)
  })
})
