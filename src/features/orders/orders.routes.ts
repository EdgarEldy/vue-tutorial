import type { RouteRecordRaw } from 'vue-router'

/** Authenticated shell routes for the order list and detail pages. */
export const orderRoutes: RouteRecordRaw[] = [
  { path: 'orders', name: 'orders', component: () => import('./views/OrdersView.vue') },
  { path: 'orders/:id', name: 'order-detail', component: () => import('./views/OrderDetailView.vue') },
]
