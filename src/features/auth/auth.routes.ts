import type { RouteRecordRaw } from 'vue-router'

/** Public authentication pages are intentionally outside the protected shell. */
export const authRoutes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
  { path: '/register', name: 'register', component: () => import('./views/RegisterView.vue') },
  { path: '/activate-account', name: 'activate-account', component: () => import('./views/ActivateAccountView.vue') },
  { path: '/forgot-password', name: 'forgot-password', component: () => import('./views/ForgotPasswordView.vue') },
  { path: '/reset-password', name: 'reset-password', component: () => import('./views/ResetPasswordView.vue') },
]

/** The profile is a child of the shell and explicitly requires a valid session. */
export const profileRoute: RouteRecordRaw = {
  path: 'profile',
  name: 'profile',
  component: () => import('./views/ProfileView.vue'),
  meta: { requiresAuth: true },
}
