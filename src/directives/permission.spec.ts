import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, withDirectives } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { permissionDirective } from './permission'

function createToken(permissions: string[]): string {
  const encodedPayload = btoa(
    JSON.stringify({
      sub: 'alex',
      jti: 'session',
      roles: [],
      permissions,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')

  return `header.${encodedPayload}.signature`
}

const PermissionHost = defineComponent({
  props: {
    revision: { type: Number, required: true },
  },
  setup(props) {
    return () =>
      h('div', { 'data-revision': props.revision }, [
        h('span', { 'data-testid': 'before' }, 'Before'),
        withDirectives(
          h('button', { 'data-testid': 'permission-action' }, 'Read products'),
          [[permissionDirective, 'PRODUCT:READ']],
        ),
        h('span', { 'data-testid': 'after' }, 'After'),
      ])
  },
})

describe('v-permission directive', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('hides an element when the permission is absent', () => {
    const view = render(PermissionHost, { props: { revision: 0 }, global: { plugins: [pinia] } })

    expect(view.queryByTestId('permission-action')).toBeNull()
  })

  it('shows an element when the permission is present', () => {
    useAuthStore(pinia).setToken(createToken(['PRODUCT:READ']))

    const view = render(PermissionHost, { props: { revision: 0 }, global: { plugins: [pinia] } })

    expect(view.getByTestId('permission-action').textContent).toBe('Read products')
  })

  it('restores a hidden element in place when the permission is granted', async () => {
    const store = useAuthStore(pinia)
    store.setToken(createToken([]))
    const view = render(PermissionHost, { props: { revision: 0 }, global: { plugins: [pinia] } })

    expect(view.queryByTestId('permission-action')).toBeNull()

    store.setToken(createToken(['PRODUCT:READ']))
    const action = view.getByTestId('permission-action')
    expect(view.getByTestId('before').nextElementSibling).toBe(action)
    expect(action.nextElementSibling).toBe(view.getByTestId('after'))

    store.clearToken()
    expect(view.queryByTestId('permission-action')).toBeNull()
  })

  it('removes its anchor and stops reacting after unmount', () => {
    const store = useAuthStore(pinia)
    const view = render(PermissionHost, { props: { revision: 0 }, global: { plugins: [pinia] } })
    const host = view.getByTestId('before').parentElement

    view.unmount()
    store.setToken(createToken(['PRODUCT:READ']))

    expect(host?.querySelector('[data-testid="permission-action"]')).toBeNull()
    expect(Array.from(host?.childNodes ?? []).some((node) => node.nodeType === Node.COMMENT_NODE)).toBe(false)
  })
})
