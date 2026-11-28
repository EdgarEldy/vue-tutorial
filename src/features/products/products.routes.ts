import type { RouteRecordRaw } from 'vue-router'

/** Public shell routes lazily load product list and detail pages. */
export const productRoutes: RouteRecordRaw[] = [
  {
    path: 'products',
    name: 'products',
    component: () => import('./views/ProductsView.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: 'products/:id',
    name: 'product-detail',
    component: () => import('./views/ProductDetailView.vue'),
    meta: { requiresAuth: false },
  },
]
