import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import { roleDirective } from '@/directives/role'
import Shell from './Shell.vue'

describe('dashboard sample data notice', () => {
  const vuetify = createVuetify({ components })

  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
    setActivePinia(createPinia())
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('labels the example figures and orders on the dashboard only', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/categories', component: { template: '<div />' } },
      ],
    })
    await router.push('/')
    await router.isReady()
    const view = render(Shell, {
      global: { plugins: [vuetify, pinia, router], directives: { role: roleDirective } },
    })

    expect(view.getByText(/demo data:.*figures and orders.*not live store data/i)).toBeTruthy()
    expect(view.getByText('$84,320')).toBeTruthy()
    expect(view.getByText('#1042')).toBeTruthy()

    await router.push('/categories')
    expect(view.queryByText(/demo data:.*figures and orders.*not live store data/i)).toBeNull()
  })
})
