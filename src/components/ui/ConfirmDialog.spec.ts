import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { components, createVuetify } from 'vuetify/dist/vuetify.js'
import ConfirmDialog from './ConfirmDialog.vue'

describe('ConfirmDialog', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
    vi.stubGlobal('visualViewport', new EventTarget())
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('prevents dismissal during a pending operation', async () => {
    const view = render(ConfirmDialog, {
      props: { modelValue: true, title: 'Delete', message: 'Continue?', loading: true },
      global: { plugins: [createVuetify({ components })] },
    })
    await screen.findByText('Continue?')

    await fireEvent.keyDown(document, { key: 'Escape' })
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByText('Continue?')).toBeTruthy()

    await view.rerender({ modelValue: true, title: 'Delete', message: 'Continue?', loading: false })
    await fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(view.emitted('update:modelValue')).toEqual([[false]]))
  })
})
