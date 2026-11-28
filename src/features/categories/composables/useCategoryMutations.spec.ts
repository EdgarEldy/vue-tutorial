import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/vue'
import { defineComponent, h } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { AppError } from '@/types/api'
import * as service from '../service'
import { useCreateCategory, useDeleteCategory, useUpdateCategory } from './useCategoryMutations'

const category = { id: 12, category_name: 'Books', created_at: '', updated_at: '', products: [] }
function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  let hooks: { create: ReturnType<typeof useCreateCategory>; update: ReturnType<typeof useUpdateCategory>; remove: ReturnType<typeof useDeleteCategory> } | undefined
  const Harness = defineComponent({
    setup() {
      hooks = { create: useCreateCategory(), update: useUpdateCategory(), remove: useDeleteCategory() }
      return () => h('div')
    },
  })
  render(Harness, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient: client }]] } })
  if (!hooks) throw new Error('Hooks were not mounted')
  return { hooks, client }
}

describe('category mutations', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('passes arguments and invalidates category caches after each successful mutation', async () => {
    const create = vi.spyOn(service, 'create').mockResolvedValue(category)
    const update = vi.spyOn(service, 'update').mockResolvedValue(category)
    const remove = vi.spyOn(service, 'delete').mockResolvedValue()
    const { hooks, client } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    await hooks.create.mutateAsync({ category_name: 'Books' })
    expect(create).toHaveBeenCalledWith({ category_name: 'Books' }, expect.anything())
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['categories'] })
    invalidate.mockClear()
    await hooks.update.mutateAsync({ id: 12, request: { category_name: 'New' } })
    expect(update).toHaveBeenCalledWith(12, { category_name: 'New' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['categories'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['products'] })
    invalidate.mockClear()
    await hooks.remove.mutateAsync(12)
    expect(remove).toHaveBeenCalledWith(12, expect.anything())
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['categories'] })
  })

  it('does not invalidate on a rejected deletion', async () => {
    vi.spyOn(service, 'delete').mockRejectedValue(new AppError('BUSINESS_RULE', 422, 'Has products'))
    const { hooks, client } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    await expect(hooks.remove.mutateAsync(12)).rejects.toMatchObject({ kind: 'BUSINESS_RULE', status: 422 })
    expect(invalidate).not.toHaveBeenCalled()
  })
})
