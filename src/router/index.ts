import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { authenticated, permission, role } from '@/router/guards'
import { authRoutes, profileRoute } from '@/features/auth/auth.routes'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    role?: string
    permission?: string
  }
}

const routes: RouteRecordRaw[] = [
  ...authRoutes,
  {
    path: '/',
    component: () => import('@/components/layout/Shell.vue'),
    meta: { requiresAuth: true },
    children: [
      profileRoute,
      {
        path: 'categories',
        name: 'categories',
        component: () => import('@/components/layout/NotFound.vue'),
        meta: { requiresAuth: false },
      },
      {
        path: 'products',
        name: 'products',
        component: () => import('@/components/layout/NotFound.vue'),
        meta: { requiresAuth: false },
      },
      {
        path: 'customers',
        name: 'customers',
        component: () => import('@/components/layout/NotFound.vue'),
      },
      {
        path: 'orders',
        name: 'orders',
        component: () => import('@/components/layout/NotFound.vue'),
      },
      {
        path: 'admin/users',
        name: 'users',
        component: () => import('@/components/layout/NotFound.vue'),
        meta: { role: 'ADMIN' },
      },
      {
        path: 'admin/roles',
        name: 'roles',
        component: () => import('@/components/layout/NotFound.vue'),
        meta: { role: 'ADMIN' },
      },
      {
        path: 'admin/permissions',
        name: 'permissions',
        component: () => import('@/components/layout/NotFound.vue'),
        meta: { role: 'ADMIN' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/components/layout/NotFound.vue'),
  },
]

/**
 * Provides lazy-loaded shell and feature routes with centralized auth and RBAC checks.
 */
export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

// beforeEach composes route metadata into reusable guards before any page is entered.
router.beforeEach(async (to, from) => {
  if (to.meta.requiresAuth) {
    const authResult = await authenticated(to, from)
    if (authResult !== true) return authResult
  }

  if (to.meta.role) {
    const roleResult = await role(to.meta.role)(to, from)
    if (roleResult !== true) return roleResult
  }

  if (to.meta.permission) {
    const permissionResult = await permission(to.meta.permission)(to, from)
    if (permissionResult !== true) return permissionResult
  }

  return true
})
