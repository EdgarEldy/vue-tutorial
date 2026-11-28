import { ref } from 'vue'

const visible = ref(false)
const message = ref('')
const color = ref<'error' | 'success' | 'info'>('info')

/**
 * Shares a transient notification channel without putting server state into Pinia.
 * @returns Reactive snackbar state and a function to display a message.
 */
export function useSnackbar() {
  /**
   * Displays a message using a Vuetify semantic color.
   * @param text - The user-facing notification.
   * @param tone - The semantic notification color.
   * @returns Nothing; the app-level snackbar observes these refs.
   */
  function show(text: string, tone: 'error' | 'success' | 'info' = 'info'): void {
    message.value = text
    color.value = tone
    visible.value = true
  }

  return { visible, message, color, show }
}
