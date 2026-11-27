import { beforeEach, describe, expect, it } from 'vitest'
import { useSnackbar } from './useSnackbar'

describe('shared snackbar', () => {
  beforeEach(() => {
    const snackbar = useSnackbar()
    snackbar.visible.value = false
    snackbar.message.value = ''
    snackbar.color.value = 'info'
  })

  it('shares notification state between consumers', () => {
    const sender = useSnackbar()
    const receiver = useSnackbar()
    sender.show('Access denied', 'error')
    expect(receiver.visible.value).toBe(true)
    expect(receiver.message.value).toBe('Access denied')
    expect(receiver.color.value).toBe('error')
  })

  it('uses the informational tone by default', () => {
    const snackbar = useSnackbar()
    snackbar.show('Updated')
    expect(snackbar.color.value).toBe('info')
    expect(snackbar.message.value).toBe('Updated')
  })
})
