import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, withDirectives } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { roleDirective } from './role'

function createToken(roles: string[]): string {
  const encodedPayload = btoa(
    JSON.stringify({
      sub: 'alex',
      jti: 'session',
      roles,
      permissions: [],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')

  return `header.${encodedPayload}.signature`
}

const RoleHost = defineComponent({
  props: {
    revision: { type: Number, required: true },
  },
  setup(props) {
    return () =>
      h('div', { 'data-revision': props.revision }, [
        h('span', { 'data-testid': 'before' }, 'Before'),
        withDirectives(
          h('button', { 'data-testid': 'role-action' }, 'Admin action'),
          [[roleDirective, 'ADMIN']],
        ),
        h('span', { 'data-testid': 'after' }, 'After'),
      ])
  },
})

describe('v-role directive', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('hides an element when the user does not have the requested role', () => {
    const view = render(RoleHost, { props: { revision: 0 }, global: { plugins: [pinia] } })

    expect(view.queryByTestId('role-action')).toBeNull()
  })

  it('shows an element when the user has the requested role', () => {
    useAuthStore(pinia).setToken(createToken(['ADMIN']))

    const view = render(RoleHost, { props: { revision: 0 }, global: { plugins: [pinia] } })

    expect(view.getByTestId('role-action').textContent).toBe('Admin action')
  })

  it('restores a hidden element in place when the role becomes available', async () => {
    const store = useAuthStore(pinia)
    store.setToken(createToken([]))
    const view = render(RoleHost, { props: { revision: 0 }, global: { plugins: [pinia] } })

    expect(view.queryByTestId('role-action')).toBeNull()

    store.setToken(createToken(['ADMIN']))
    expect(view.getByTestId('role-action').textContent).toBe('Admin action')
    expect(view.getByTestId('before').nextElementSibling).toBe(view.getByTestId('role-action'))
    expect(view.getByTestId('role-action').nextElementSibling).toBe(view.getByTestId('after'))

    store.clearToken()
    expect(view.queryByTestId('role-action')).toBeNull()
  })

  it('removes its anchor and stops reacting after unmount', () => {
    const store = useAuthStore(pinia)
    const view = render(RoleHost, { props: { revision: 0 }, global: { plugins: [pinia] } })
    const host = view.getByTestId('before').parentElement

    view.unmount()
    store.setToken(createToken(['ADMIN']))

    expect(host?.querySelector('[data-testid="role-action"]')).toBeNull()
    expect(Array.from(host?.childNodes ?? []).some((node) => node.nodeType === Node.COMMENT_NODE)).toBe(false)
  })
})
