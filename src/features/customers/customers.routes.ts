import type { RouteRecordRaw } from 'vue-router'

/** Authenticated shell routes for customer lists, details and order history. */
export const customerRoutes: RouteRecordRaw[] = [
  { path: 'customers', name: 'customers', component: () => import('./views/CustomersView.vue') },
  { path: 'customers/:id', name: 'customer-detail', component: () => import('./views/CustomerDetailView.vue') },
  { path: 'customers/:id/orders', name: 'customer-orders', component: () => import('./views/CustomerOrdersView.vue') },
]
