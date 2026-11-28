# Architecture

[Français](../fr/02-architecture.md) · [Contents](01-overview.md)

## Actual layout

- `src/main.ts` installs Pinia, Vuetify, Vue Router, directives and Vue Query; `App.vue` verifies restored sessions and displays notifications.
- `src/router` assembles feature routes and applies guards; `components/layout/Shell.vue` contains navigation and the dashboard.
- `src/features/<domain>` groups the domain's views, dialogs, services, types and composables. RBAC routes live in `features/rbac`; the other operations live in `users`, `roles` and `permissions`.
- `src/plugins` configures Axios, Vue Query and Vuetify; `stores/auth.ts` owns the session; `composables`, `directives`, `components/ui`, `types` and `utils` contain shared pieces.

## Follow a request

A view calls a Vue Query composable, which calls an Axios service. The service unwraps `data` from `ApiResponse<T>`; a page contains `content`, `page`, `size`, `totalElements` and `totalPages`. Mutations update or invalidate relevant queries. Server data lives in Vue Query, not the Pinia session store.

`api` adds the bearer token to protected requests; `publicApi` does not. The default base is `/api/v1`. Vue Query uses a 30-second `staleTime`, one retry and no focus refetch; mutations are not retried automatically.

Sensitive customer, order and cart data is scoped to the session `jti`, and its cache is removed on session change. See [auth](04-core-and-auth.md) and [orders](08-orders.md).
