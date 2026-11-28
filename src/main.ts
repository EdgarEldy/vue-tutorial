import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin, queryClient } from '@/plugins/query'
import App from '@/App.vue'
import { registerDirectives } from '@/directives'
import { router } from '@/router'
import { vuetify } from '@/plugins/vuetify'

const app = createApp(App)

// Pinia is installed before mount so setup components can access the auth store.
app.use(createPinia())
app.use(vuetify)
app.use(router)
registerDirectives(app)

// Vue Query shares one configured cache for all feature query composables.
app.use(VueQueryPlugin, { queryClient })

app.mount('#app')
