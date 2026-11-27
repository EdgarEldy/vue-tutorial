<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDisplay, useTheme } from 'vuetify'
import { useAuthStore } from '@/stores/auth'

interface DashboardMetric {
  label: string
  value: string
  note: string
  icon: string
  tone: 'success' | 'warning'
}

interface DemoOrder {
  id: string
  customer: string
  date: string
  total: string
  status: 'Delivered' | 'Shipped' | 'Processing' | 'Cancelled'
}

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const display = useDisplay()
const theme = useTheme()

// refs make the responsive drawer and theme switch reactive to user interaction.
const drawer = ref(!display.mobile.value)
// A temporary mobile drawer should start closed so it never covers the dashboard content.
watch(display.mobile, (isMobile) => {
  drawer.value = !isMobile
})
const isDark = computed(() => theme.global.current.value.dark)
const userName = computed(() => authStore.claims?.sub ?? 'Guest')
const userRole = computed(() => authStore.roles[0])
const pageTitle = computed(() => {
  const segment = route.path.split('/').filter(Boolean).pop()
  return segment ? segment.charAt(0).toUpperCase() + segment.slice(1) : 'Dashboard'
})

const navigationItems = [
  { title: 'Dashboard', icon: 'mdi-view-dashboard-outline', to: '/' },
  { title: 'Categories', icon: 'mdi-shape-outline', to: '/categories' },
  { title: 'Products', icon: 'mdi-package-variant-closed', to: '/products' },
  { title: 'Customers', icon: 'mdi-account-group-outline', to: '/customers' },
  { title: 'Orders', icon: 'mdi-receipt-text-outline', to: '/orders' },
]

const dashboardMetrics: DashboardMetric[] = [
  {
    label: 'Total Revenue',
    value: '$84,320',
    note: '↑ 12.4% vs last month',
    icon: 'mdi-currency-usd',
    tone: 'success',
  },
  {
    label: 'Orders',
    value: '1,284',
    note: '↑ 8.1% vs last month',
    icon: 'mdi-cart-outline',
    tone: 'success',
  },
  {
    label: 'Customers',
    value: '3,409',
    note: '↑ 3.7% vs last month',
    icon: 'mdi-account-group-outline',
    tone: 'success',
  },
  {
    label: 'Products',
    value: '247',
    note: '↓ 2 inactive',
    icon: 'mdi-package-variant-closed',
    tone: 'warning',
  },
]

const recentOrders: DemoOrder[] = [
  { id: '#1042', customer: 'Alice Martin', date: '26 Nov 2026', total: '$124.50', status: 'Delivered' },
  { id: '#1041', customer: 'Bob Chen', date: '25 Nov 2026', total: '$89.00', status: 'Shipped' },
  { id: '#1040', customer: 'Carol White', date: '25 Nov 2026', total: '$340.00', status: 'Processing' },
  { id: '#1039', customer: 'David Kim', date: '24 Nov 2026', total: '$57.20', status: 'Cancelled' },
  { id: '#1038', customer: 'Eva Brown', date: '23 Nov 2026', total: '$210.00', status: 'Delivered' },
]

/**
 * Selects an accessible Vuetify color for each static dashboard order status.
 * @param status - The status label shown in the recent-orders table.
 * @returns A theme color that distinguishes the status without changing its text.
 */
function statusColor(status: DemoOrder['status']): string {
  switch (status) {
    case 'Delivered':
      return 'success'
    case 'Shipped':
      return 'info'
    case 'Processing':
      return 'warning'
    case 'Cancelled':
      return 'error'
  }
}

/**
 * Toggles between the two themes registered by the Vuetify plugin.
 * @returns Nothing; Vuetify updates the application theme reactively.
 */
function toggleTheme(): void {
  theme.global.name.value = isDark.value ? 'light' : 'dark'
}

/**
 * Clears local state and navigates without waiting for server-side revocation.
 * @returns A promise that settles after navigation and the bounded revocation request.
 */
async function signOut(): Promise<void> {
  const revocation = authStore.logout()
  await router.push('/login')
  await revocation
}
</script>

<template>
  <v-layout class="shop-shell">
    <v-navigation-drawer
      v-model="drawer"
      :permanent="!$vuetify.display.mobile"
      :temporary="$vuetify.display.mobile"
      width="248"
    >
      <div class="brand-lockup">
        <v-avatar color="primary" rounded="lg" size="38">
          <v-icon icon="mdi-storefront-outline" color="white" />
        </v-avatar>
        <span class="brand-lockup__name">ShopAdmin</span>
      </div>

      <v-divider class="mx-4" />

      <v-list class="navigation-list" nav>
        <v-list-item
          v-for="item in navigationItems"
          :key="item.to"
          :to="item.to"
          :prepend-icon="item.icon"
          :title="item.title"
          rounded="lg"
          exact
        />

        <div v-role="'ADMIN'" class="admin-navigation">
          <div class="navigation-section-label">Administration</div>
          <v-list-item
            to="/admin/users"
            prepend-icon="mdi-account-cog-outline"
            title="Users"
            rounded="lg"
          />
          <v-list-item
            to="/admin/roles"
            prepend-icon="mdi-shield-account-outline"
            title="Roles"
            rounded="lg"
          />
          <v-list-item
            to="/admin/permissions"
            prepend-icon="mdi-key-chain-variant"
            title="Permissions"
            rounded="lg"
          />
        </div>
      </v-list>

      <template #append>
        <div class="drawer-footer">
          <v-icon icon="mdi-shield-check-outline" color="primary" size="18" />
          <span>Secure workspace</span>
        </div>
      </template>
    </v-navigation-drawer>

    <v-app-bar flat class="top-bar">
      <v-app-bar-nav-icon aria-label="Toggle navigation" @click="drawer = !drawer" />
      <v-app-bar-title class="top-bar__title">{{ pageTitle }}</v-app-bar-title>

      <v-spacer />

      <v-btn
        :icon="isDark ? 'mdi-white-balance-sunny' : 'mdi-moon-waning-crescent'"
        variant="text"
        aria-label="Toggle theme"
        @click="toggleTheme"
      />
      <v-btn icon="mdi-bell-outline" variant="text" aria-label="Notifications" class="notification-button">
        <v-badge dot color="primary" floating>
          <v-icon icon="mdi-bell-outline" />
        </v-badge>
      </v-btn>

      <v-menu>
        <template #activator="{ props: menuProps }">
          <v-btn v-bind="menuProps" class="profile-button" variant="text">
            <v-avatar color="primary" size="34" class="mr-2">
              {{ userName.charAt(0).toUpperCase() || 'G' }}
            </v-avatar>
            <span class="profile-button__identity">
              <span class="profile-button__name">{{ userName }}</span>
              <v-chip v-if="userRole" size="x-small" color="primary" variant="tonal">
                {{ userRole }}
              </v-chip>
            </span>
            <v-icon icon="mdi-chevron-down" size="18" class="ml-1" />
          </v-btn>
        </template>
        <v-list density="compact" min-width="180">
          <v-list-item
            v-if="authStore.isAuthenticated"
            to="/profile"
            prepend-icon="mdi-account-outline"
            title="View profile"
          />
          <v-list-item
            prepend-icon="mdi-logout"
            title="Sign out"
            @click="signOut"
          />
        </v-list>
      </v-menu>
    </v-app-bar>

    <v-main class="shell-main" :class="{ 'shell-main--drawer-open': drawer && !display.mobile.value }">
      <div v-if="route.path === '/'" class="dashboard-content">
        <v-alert type="info" variant="tonal" class="mb-4">
          Demo data: the figures and orders below are examples, not live store data.
        </v-alert>
        <section class="metrics-grid" aria-label="Store overview">
          <v-card
            v-for="metric in dashboardMetrics"
            :key="metric.label"
            class="metric-card"
            rounded="lg"
            variant="flat"
          >
            <div class="metric-card__topline">
              <span class="metric-card__label">{{ metric.label }}</span>
              <v-avatar color="primary" variant="tonal" size="38">
                <v-icon :icon="metric.icon" size="20" />
              </v-avatar>
            </div>
            <div class="metric-card__value">{{ metric.value }}</div>
            <div class="metric-card__note" :class="`text-${metric.tone}`">
              {{ metric.note }}
            </div>
          </v-card>
        </section>

        <v-card class="orders-card" rounded="lg" variant="flat">
          <div class="orders-card__header">
            <div>
              <h2 class="orders-card__title">Recent Orders</h2>
              <p class="orders-card__subtitle">A quick look at the latest store activity</p>
            </div>
            <v-btn to="/orders" color="primary" variant="text" append-icon="mdi-arrow-right">
              View all
            </v-btn>
          </div>

          <v-table class="orders-table">
            <thead>
              <tr>
                <th scope="col">Order #</th>
                <th scope="col">Customer</th>
                <th scope="col">Date</th>
                <th scope="col">Total</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="order in recentOrders" :key="order.id">
                <td class="order-number">{{ order.id }}</td>
                <td>{{ order.customer }}</td>
                <td class="muted-cell">{{ order.date }}</td>
                <td class="order-total">{{ order.total }}</td>
                <td>
                  <v-chip
                    :color="statusColor(order.status)"
                    size="small"
                    variant="tonal"
                    rounded="pill"
                  >
                    {{ order.status }}
                  </v-chip>
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-card>
      </div>

      <!-- RouterView renders lazy feature placeholders inside the persistent shell. -->
      <RouterView />
    </v-main>
  </v-layout>
</template>

<style scoped>
.shop-shell {
  width: 100%;
  min-width: 0;
  min-height: 100vh;
  overflow-x: hidden;
  background: rgb(var(--v-theme-background));
}

:deep(.v-navigation-drawer) {
  color: #f8fafc;
  background: #1e1b4b;
}

.brand-lockup {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1.4rem 1.5rem 1.2rem;
}

.brand-lockup__name {
  color: #f8fafc;
  font-size: 1.1rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.navigation-list {
  padding: 1rem 0.8rem;
}

.navigation-list :deep(.v-list-item) {
  margin-bottom: 0.25rem;
  color: rgba(224, 231, 255, 0.74);
}

.navigation-list :deep(.v-list-item--active) {
  color: #ffffff;
  background: rgba(var(--v-theme-primary), 0.2);
}

.admin-navigation {
  margin-top: 1.25rem;
}

.navigation-section-label {
  padding: 0.65rem 1rem 0.45rem;
  color: rgba(199, 210, 254, 0.54);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}

.drawer-footer {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  margin: 0.75rem 1.1rem 1.2rem;
  padding: 0.75rem;
  border: 1px solid rgba(165, 180, 252, 0.2);
  border-radius: 0.75rem;
  color: rgba(224, 231, 255, 0.66);
  font-size: 0.78rem;
}

.top-bar {
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  background: rgb(var(--v-theme-surface));
}

.top-bar__title {
  font-size: 1.05rem;
  font-weight: 650;
}

.profile-button {
  min-height: 52px;
  margin: 0 0.65rem;
  padding: 0 0.5rem;
  text-transform: none;
}

.profile-button__identity {
  display: flex;
  align-items: flex-start;
  flex-direction: column;
  gap: 0.1rem;
}

.profile-button__name {
  color: rgb(var(--v-theme-on-surface));
  font-size: 0.82rem;
  font-weight: 600;
}

.shell-main {
  min-width: 0;
  padding: calc(64px + 3rem) 3rem 2rem;
}

.shell-main--drawer-open {
  padding-left: calc(248px + 3rem);
}

.dashboard-content {
  width: 100%;
  min-width: 0;
  max-width: 1440px;
  margin: 0 auto;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.1rem;
  margin-bottom: 1.5rem;
}

.metric-card,
.orders-card {
  border: 1px solid rgba(var(--v-theme-on-surface), 0.07);
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 10px 24px rgba(2, 6, 23, 0.12);
}

.metric-card {
  padding: 1.25rem;
}

.metric-card__topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.metric-card__label {
  color: rgba(var(--v-theme-on-surface), 0.62);
  font-size: 0.85rem;
  font-weight: 500;
}

.metric-card__value {
  margin-top: 1.15rem;
  color: rgb(var(--v-theme-on-surface));
  font-size: clamp(1.5rem, 3vw, 1.9rem);
  font-weight: 700;
  letter-spacing: -0.04em;
}

.metric-card__note {
  margin-top: 0.45rem;
  font-size: 0.78rem;
  font-weight: 500;
}

.orders-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.3rem 1.5rem;
}

.orders-card__title {
  margin: 0;
  color: rgb(var(--v-theme-on-surface));
  font-size: 1.05rem;
  font-weight: 650;
}

.orders-card__subtitle {
  margin-top: 0.3rem;
  color: rgba(var(--v-theme-on-surface), 0.54);
  font-size: 0.8rem;
}

.orders-table :deep(th) {
  height: 48px !important;
  color: rgba(var(--v-theme-on-surface), 0.56) !important;
  font-size: 0.72rem !important;
  font-weight: 650 !important;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.orders-table :deep(td) {
  height: 58px !important;
  color: rgb(var(--v-theme-on-surface));
  font-size: 0.84rem;
}

.orders-table :deep(tbody tr:hover) {
  background: rgba(var(--v-theme-primary), 0.045);
}

.order-number,
.order-total {
  font-weight: 600;
}

.muted-cell {
  color: rgba(var(--v-theme-on-surface), 0.58) !important;
}

@media (max-width: 1100px) {
  .shell-main {
    padding: calc(64px + 2rem) 2rem 1.75rem;
  }

  .shell-main--drawer-open {
    padding-left: calc(248px + 2rem);
  }

  .metrics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 700px) {
  .shell-main {
    padding: calc(64px + 1.1rem) 1.1rem 1.1rem;
  }

  .metrics-grid {
    gap: 0.75rem;
  }

  .metric-card {
    padding: 1rem;
  }

  .notification-button {
    display: none;
  }
}

@media (max-width: 520px) {
  .metrics-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .profile-button__identity {
    display: none;
  }

  .orders-card__header {
    align-items: flex-start;
    flex-direction: column;
  }

  .orders-table :deep(th),
  .orders-table :deep(td) {
    padding-inline: 0.6rem !important;
  }
}
</style>
