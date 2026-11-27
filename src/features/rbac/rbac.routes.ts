import type { RouteRecordRaw } from 'vue-router'

/** Shell child routes require ADMIN; aliases preserve the existing sidebar URLs. */
export const rbacRoutes: RouteRecordRaw[] = [
  {
    path: 'users',
    alias: '/admin/users',
    name: 'users',
    component: () => import('@/features/users/views/UsersView.vue'),
    meta: { requiresAuth: true, role: 'ADMIN' },
  },
  {
    path: 'roles',
    alias: '/admin/roles',
    name: 'roles',
    component: () => import('@/features/roles/views/RolesView.vue'),
    meta: { requiresAuth: true, role: 'ADMIN' },
  },
  {
    path: 'permissions',
    alias: '/admin/permissions',
    name: 'permissions',
    component: () => import('@/features/permissions/views/PermissionsView.vue'),
    meta: { requiresAuth: true, role: 'ADMIN' },
  },
]
