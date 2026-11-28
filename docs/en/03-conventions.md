# Conventions

[Français](../fr/03-conventions.md) · [Contents](01-overview.md)

## Reading and extending a feature

Components generally use Vue 3 with `<script setup lang="ts">`, Vuetify views and dialogs, and `use...` composables. The `@/` alias points to `src`. Keep HTTP calls in services and server state in Vue Query; place request and response types in the feature. Shared components include `LoadingSpinner`, `ErrorBanner`, `EmptyState` and `ConfirmDialog`.

Bodies and models preserve the contract's `snake_case` names, such as `product_name`; product filter parameters use `categoryId`, `productName`, `minPrice` and `maxPrice`. Do not confuse zero-based API pages with one-based Vuetify pages.

## Validation and errors

Forms combine Vuetify rules and Zod schemas. Mirror the [contract](../../contracts/API_CONTRACT.md) constraints without assuming browser validation is sufficient. `mapApiError` normalizes failures into `AppError`: validation, unauthenticated, forbidden, not found, conflict, business rule, server and network. A login 401 stays a form error; other 401s may clear the session and redirect. A 403 shows an “Access denied” notification. Field errors can appear beside fields.

Before proposing changes, use the [validation commands](00-setup.md) and test the relevant loading, error, empty, permission and success states.
