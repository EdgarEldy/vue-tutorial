import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { AppError } from '@/types/api'
import { useAuthStore } from '@/stores/auth'
import CustomerFormDialog from './CustomerFormDialog.vue'

const mocks = vi.hoisted(() => ({ customer: vi.fn(), create: vi.fn(), update: vi.fn() }))
vi.mock('../composables/useCustomers', () => ({ useCustomer: mocks.customer }))
vi.mock('../composables/useCustomerMutations', () => ({ useCreateCustomer: mocks.create, useUpdateCustomer: mocks.update }))
const customer = { id: 7, first_name: 'Ada', last_name: 'Lovelace', telephone: '+123456789', email: 'ada@example.test', address: 'London', products: [], total: 0 }
const token = (roles: string[]) => `x.${btoa(JSON.stringify({ sub: 'user', jti: '1', roles, permissions: [], exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`
let pinia: ReturnType<typeof createPinia>
let create: ReturnType<typeof vi.fn>
let update: ReturnType<typeof vi.fn>
let reload: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('visualViewport', undefined)
  localStorage.clear()
  sessionStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setToken(token(['ADMIN']))
  create = vi.fn()
  update = vi.fn()
  reload = vi.fn()
  mocks.customer.mockReturnValue({ refetch: reload })
  mocks.create.mockReturnValue({ mutateAsync: create, isPending: ref(false) })
  mocks.update.mockReturnValue({ mutateAsync: update, isPending: ref(false) })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks() })

function show(edit = true) {
  return render(CustomerFormDialog, {
    props: { modelValue: true, customer: edit ? customer : null },
    global: { plugins: [pinia, createVuetify({ components, directives }), [VueQueryPlugin, { queryClient: new QueryClient() }]] },
  })
}
async function fill() {
  await fireEvent.update(await screen.findByLabelText('First name'), ' Ada ')
  await fireEvent.update(screen.getByLabelText('Last name'), ' Lovelace ')
  await fireEvent.update(screen.getByLabelText('Email'), ' ada@example.test ')
  await fireEvent.update(screen.getByLabelText('Phone'), ' +1 (234) 567-890 ')
  await fireEvent.update(screen.getByLabelText('Address'), ' London ')
}

describe('customer form', () => {
  it('renders all five fields prefilled for editing', async () => {
    show()
    for (const [label, value] of Object.entries({ 'First name': 'Ada', 'Last name': 'Lovelace', Email: 'ada@example.test', Phone: '+123456789', Address: 'London' })) {
      expect((await screen.findByLabelText(label) as HTMLInputElement).value).toBe(value)
    }
  })

  it('validates required fields before creating', async () => {
    show(false)
    await fireEvent.click(await screen.findByRole('button', { name: 'Create' }))
    expect(await screen.findByText('First name is required')).toBeTruthy()
    expect(await screen.findByText('Last name is required')).toBeTruthy()
    expect(await screen.findByText('Enter a valid telephone number')).toBeTruthy()
    expect(await screen.findByText('Enter a valid email address')).toBeTruthy()
    expect(await screen.findByText('Address is required')).toBeTruthy()
    expect(create).not.toHaveBeenCalled()
  })

  it.each(['123456', 'abc1234567', '123456789012345678901', '12+345678'])('rejects invalid telephone %s', async (phone) => {
    show()
    await fireEvent.update(await screen.findByLabelText('Phone'), phone)
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Enter a valid telephone number')).toBeTruthy()
    expect(update).not.toHaveBeenCalled()
  })

  it('creates with trimmed, valid fields and closes on success', async () => {
    create.mockResolvedValue(customer)
    const view = show(false)
    await fill()
    await fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith({
      first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test',
      telephone: '+1 (234) 567-890', address: 'London',
    }))
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('submits the edited customer with its id', async () => {
    update.mockResolvedValue(customer)
    const view = show()
    await fireEvent.update(await screen.findByLabelText('Address'), ' Paris ')
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ id: 7, request: {
      first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test', telephone: '+123456789', address: 'Paris',
    } }))
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('shows a 422 duplicate-email message and keeps the draft open', async () => {
    update.mockRejectedValue(new AppError('BUSINESS_RULE', 422, 'Email already exists'))
    const view = show()
    await fireEvent.update(await screen.findByLabelText('Address'), 'Draft address')
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Email already exists')).toBeTruthy()
    expect((screen.getByLabelText('Address') as HTMLInputElement).value).toBe('Draft address')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('injects server field errors without closing', async () => {
    update.mockRejectedValue(new AppError('VALIDATION', 400, 'Invalid fields', { email: 'Email is invalid' }))
    const view = show()
    await fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Email is invalid')).toBeTruthy()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('reloads a conflicting draft only when requested', async () => {
    update.mockRejectedValue(new AppError('CONFLICT', 409, 'Changed elsewhere'))
    reload.mockResolvedValue({ isSuccess: true, data: { ...customer, first_name: 'Latest' } })
    const view = show()
    await fireEvent.update(await screen.findByLabelText('First name'), 'Draft')
    await fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Changed elsewhere')).toBeTruthy()
    expect((screen.getByLabelText('First name') as HTMLInputElement).value).toBe('Draft')
    expect(view.emitted('update:modelValue')).toBeUndefined()
    await fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect((screen.getByLabelText('First name') as HTMLInputElement).value).toBe('Latest'))
  })

  it('does not close a newer draft when an earlier submission resolves', async () => {
    let resolve!: (value: typeof customer) => void
    update.mockReturnValue(new Promise((done) => { resolve = done }))
    const view = show()
    await fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(update).toHaveBeenCalledOnce())
    expect((screen.getByRole('button', { name: 'Close' }) as HTMLButtonElement).disabled).toBe(true)
    await view.rerender({ modelValue: false, customer })
    await view.rerender({ modelValue: true, customer: { ...customer, id: 8, first_name: 'New draft' } })
    resolve(customer)
    await flushPromises()
    expect((screen.getByLabelText('First name') as HTMLInputElement).value).toBe('New draft')
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('hides submit and discards the old draft after the role changes', async () => {
    show()
    await fireEvent.update(await screen.findByLabelText('First name'), 'Private draft')
    useAuthStore().setToken(token(['CUSTOMER']))
    await waitFor(() => expect((screen.getByLabelText('First name') as HTMLInputElement).value).toBe('Ada'))
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
    expect(update).not.toHaveBeenCalled()
  })
})
