import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { aliases, mdi } from 'vuetify/iconsets/mdi'

/**
 * Configures the shared indigo design system, field defaults and Material Design icons.
 */
export const vuetify = createVuetify({
  components,
  directives,
  theme: {
    defaultTheme: 'light',
    themes: {
      dark: {
        dark: true,
        colors: {
          background: '#0b1020',
          surface: '#151b2d',
          'surface-variant': '#202a40',
          primary: '#3b82f6',
          secondary: '#60a5fa',
          success: '#34d399',
          warning: '#fbbf24',
          error: '#f87171',
          info: '#38bdf8',
        },
      },
      light: {
        dark: false,
        colors: {
          background: '#f1f5ff',
          surface: '#ffffff',
          'surface-variant': '#e7eefb',
          primary: '#2563eb',
          secondary: '#3b82f6',
          success: '#059669',
          warning: '#d97706',
          error: '#dc2626',
          info: '#2563eb',
        },
      },
    },
  },
  defaults: {
    VTextField: { variant: 'outlined', color: 'primary' },
    VSelect: { variant: 'outlined', color: 'primary' },
    VTextarea: { variant: 'outlined', color: 'primary' },
    VCard: { rounded: 'lg' },
  },
  icons: {
    defaultSet: 'mdi',
    aliases,
    sets: { mdi },
  },
})
