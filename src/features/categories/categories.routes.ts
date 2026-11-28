import type { RouteRecordRaw } from 'vue-router'

/** Public shell routes lazily load category pages without requiring a session. */
export const categoryRoutes: RouteRecordRaw[] = [
  {
    path: 'categories',
    name: 'categories',
    component: () => import('./views/CategoriesView.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: 'categories/:id',
    name: 'category-detail',
    component: () => import('./views/CategoryDetailView.vue'),
    meta: { requiresAuth: false },
  },
]
