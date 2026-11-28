# vue-tutorial

A complete tutorial for building a **Vue 3** frontend that consumes a REST API with Axios and
TanStack Query:

- the **backend API** from [`spring-boot-tutorial`](https://github.com/EdgarEldy/spring-boot-tutorial):
  authentication, RBAC (users, roles, permissions), categories, products, customers, orders and cart.

The backend is a Spring Boot 3.5 / Spring Security 6 API secured with JWT. This document is the
**complete specification** of the project. Read it fully before writing any code.

## Table of contents

- [Backend contract](#backend-contract)
- [Tech stack](#tech-stack)
- [Branching strategy](#branching-strategy)
- [Project structure](#project-structure)
- [Working with the REST API](#working-with-the-rest-api)
- [Authentication and RBAC](#authentication-and-rbac)
- [Error handling](#error-handling)
- [Testing strategy](#testing-strategy)
- [feature/core-architecture](#featurecore-architecture)
- [feature/auth](#featureauth)
- [feature/rbac](#featurerbac)
- [feature/categories](#featurecategories)
- [feature/products](#featureproducts)
- [feature/customers](#featurecustomers)
- [feature/orders](#featureorders)
- [Order of work](#order-of-work)
- [Code conventions](#code-conventions)
- [Concepts covered](#concepts-covered)
- [How to follow this tutorial](#how-to-follow-this-tutorial)

## Backend contract

| Item           | Value                                                                           |
|----------------|---------------------------------------------------------------------------------|
| Project        | `spring-boot-tutorial`                                                          |
| Path prefix    | `/api/v1`                                                                       |
| Documentation  | Swagger UI at `/swagger-ui.html`, OpenAPI at `/v3/api-docs`                     |
| Authentication | `POST /api/v1/auth/login` returns the JWT                                       |

Common to all endpoints:

| Item              | Value                                                                                                      |
|-------------------|------------------------------------------------------------------------------------------------------------|
| JWT               | `Authorization: Bearer <token>`; configurable lifetime; stateless                                          |
| Response envelope | Every response is an `ApiResponse<T>`: `{ success, message, data, timestamp }`                             |
| Lists             | `data` is a `PageResponse<T>`: `{ content, page, size, totalElements, totalPages }`; `page` is **0-based** |
| Errors            | `success: false`, a `message`, and in `data` an RFC 7807 `ProblemDetail`; validation errors add `fieldErrors` |
| JSON naming       | **snake_case** (`first_name`, `role_name`, `unit_price`, `total_amount`)                                    |
| Pagination params | `page` (0-based), `size`, `sort` (for example `sort=productName,asc`)                                      |

### Auth endpoints (`/api/v1/auth`)

| Method | Path                            | Body                     | Access        | Notes                                                                |
|--------|---------------------------------|--------------------------|---------------|----------------------------------------------------------------------|
| POST   | `/auth/register`                | `RegisterRequest`        | Public        | Creates a **disabled** account; sends a 6-digit OTP by email; returns `UserResponse`; 422 if username or email taken |
| POST   | `/auth/activate-account`        | `ActivateAccountRequest` | Public        | Activates the account with a 6-digit OTP; 400 on invalid or expired code |
| POST   | `/auth/login`                   | `LoginRequest`           | Public        | Returns `AuthResponse`; 401 for wrong credentials, locked or disabled account |
| POST   | `/auth/logout`                  | none                     | Authenticated | Blacklists the JWT server-side; call even if the token is locally discarded |
| POST   | `/auth/refresh-token`           | none                     | Authenticated (refresh) | Pass the refresh token as Bearer; returns a new `AuthResponse`  |
| GET    | `/auth/me`                      | none                     | Authenticated | Returns the current `UserResponse`                                   |
| POST   | `/auth/forgot-password`         | `ForgotPasswordRequest`  | Public        | Sends a reset link by email; always 200                              |
| POST   | `/auth/reset-password?token=`   | `ResetPasswordRequest`   | Public        | Token is a **query param**; body has `new_password` + `confirm_password`; 400 on invalid or expired token |

### Users endpoints (`/api/v1/users`) -- ADMIN required

| Method | Path                        | Body                     | Notes                                                                     |
|--------|-----------------------------|--------------------------|---------------------------------------------------------------------------|
| GET    | `/users`                    | none                     | Paginated; `roles` is empty in the list                                   |
| GET    | `/users/{id}`               | none                     | Detail with `roles` and their `permissions`                               |
| PUT    | `/users/{id}`               | `UpdateProfileRequest`   | Updates username and/or email; 422 if already in use                      |
| DELETE | `/users/{id}`               | none                     |                                                                           |
| PATCH  | `/users/{id}/lock`          | none                     | Returns `UserResponse`; 422 if locking own account                        |
| PATCH  | `/users/{id}/unlock`        | none                     | Returns `UserResponse`                                                    |
| PATCH  | `/users/{id}/roles`         | `UpdateUserRolesRequest` | Adds and removes roles in one call; returns the updated `UserResponse`    |

### Roles endpoints (`/api/v1/roles`) -- ADMIN required

| Method | Path                                   | Body                           | Notes                                                                      |
|--------|----------------------------------------|--------------------------------|----------------------------------------------------------------------------|
| GET    | `/roles`                               | none                           | **Paginated** (`PageResponse<RoleResponse>`); pass `size=1000` to load all |
| POST   | `/roles`                               | `RoleRequest`                  |                                                                            |
| PUT    | `/roles/{id}`                          | `RoleRequest`                  |                                                                            |
| DELETE | `/roles/{id}`                          | none                           | 422 if still assigned to users                                             |
| PATCH  | `/roles/{roleId}/permissions`          | `UpdateRolePermissionsRequest` | Adds and removes permissions in one call; returns the updated `RoleResponse` |

### Permissions endpoints (`/api/v1/permissions`) -- ADMIN required

| Method | Path              | Body                | Notes                                     |
|--------|-------------------|---------------------|-------------------------------------------|
| GET    | `/permissions`    | none                | **Paginated** (`PageResponse<PermissionResponse>`) |
| POST   | `/permissions`    | `PermissionRequest` |                                           |
| DELETE | `/permissions/{id}` | none              | 422 if still assigned to a role           |

### Categories (`/api/v1/categories`)

| Method | Path                 | Access | Notes                                                      |
|--------|----------------------|--------|------------------------------------------------------------|
| GET    | `/categories`        | Public | Paginated; `products` is empty in the list                 |
| GET    | `/categories/{id}`   | Public | Detail with `products` filled                              |
| POST   | `/categories`        | ADMIN  | Body `CategoryRequest`; 201                                |
| PUT    | `/categories/{id}`   | ADMIN  | Body `CategoryRequest`                                     |
| DELETE | `/categories/{id}`   | ADMIN  | 422 if the category still has products                     |

### Products (`/api/v1/products`)

| Method | Path               | Access | Notes                                                                                             |
|--------|--------------------|--------|---------------------------------------------------------------------------------------------------|
| GET    | `/products`        | Public | Paginated; filters: `categoryId`, `productName` (contains), `minPrice`, `maxPrice`; `sort`        |
| GET    | `/products/{id}`   | Public | Detail                                                                                            |
| POST   | `/products`        | ADMIN  | Body `ProductRequest`; 404 if category not found                                                  |
| PUT    | `/products/{id}`   | ADMIN  | Body `ProductRequest`; **409** if the product was modified by another request since it was read   |
| DELETE | `/products/{id}`   | ADMIN  |                                                                                                   |

### Customers (`/api/v1/customers`)

| Method | Path                      | Access        | Notes                                                      |
|--------|---------------------------|---------------|------------------------------------------------------------|
| GET    | `/customers`              | Authenticated | Paginated; optional `search` by name                       |
| GET    | `/customers/{id}`         | Authenticated | Detail with `products` ordered and overall `total`         |
| GET    | `/customers/{id}/orders`  | Authenticated | Paginated `PageResponse<OrderResponse>` for one customer   |
| POST   | `/customers`              | ADMIN         | Body `CustomerRequest`; email must be unique               |
| PUT    | `/customers/{id}`         | ADMIN         | Body `CustomerRequest`                                     |
| DELETE | `/customers/{id}`         | ADMIN         |                                                            |

### Orders (`/api/v1/orders`)

| Method | Path                        | Access        | Notes                                                                           |
|--------|-----------------------------|---------------|---------------------------------------------------------------------------------|
| GET    | `/orders`                   | Authenticated | Paginated **flat** `PageResponse<OrderResponse>`                                |
| GET    | `/orders/{id}`              | Authenticated | Single `OrderResponse` with `customer` and `items` embedded                     |
| POST   | `/orders`                   | Authenticated | **Cart checkout** -- no request body                                            |
| PUT    | `/orders/{id}`              | ADMIN         | Body `OrderRequest`                                                             |
| DELETE | `/orders/{id}`              | ADMIN         |                                                                                 |
| PATCH  | `/orders/{id}/status`       | ADMIN         | Body `OrderStatusUpdateRequest`                                                 |

### Cart (`/api/v1/cart`) -- Authenticated

| Method | Path                       | Body                   | Notes                                              |
|--------|----------------------------|------------------------|----------------------------------------------------|
| GET    | `/cart`                    | none                   | Returns the current user's cart                    |
| POST   | `/cart/items`              | `CartItemRequest`      | Adds an item; returns updated `CartResponse`        |
| PATCH  | `/cart/items/{itemId}`     | `CartItemUpdateRequest`| Updates quantity; returns updated `CartResponse`    |
| DELETE | `/cart/items/{itemId}`     | none                   | Removes one item; returns updated `CartResponse`    |
| DELETE | `/cart`                    | none                   | Clears all items; returns updated `CartResponse`    |

### Models (JSON shapes)

The frontend models **mirror the JSON exactly**, including snake_case names, so there is no mapping layer.

```ts
// Envelope and errors
interface ApiResponse<T>  { success: boolean; message: string; data: T; timestamp: string }
interface PageResponse<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number }
interface ProblemDetail   { type?: string; title: string; status: number; detail: string; instance: string;
                            fieldErrors?: Record<string, string> }
interface AppError        { kind: 'VALIDATION' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT'
                                | 'BUSINESS_RULE' | 'SERVER' | 'NETWORK';
                            status: number; message: string; fieldErrors?: Record<string, string> }

// Auth
interface RegisterRequest        { first_name: string; last_name: string; username: string; email: string;
                                   password: string; confirm_password: string }
interface ActivateAccountRequest { email: string; activation_code: string }  // 6-digit OTP
interface LoginRequest           { email: string; password: string }
interface AuthResponse           { access_token: string; token_type: string; refresh_token: string; expires_in: number }
interface ForgotPasswordRequest  { email: string }
interface ResetPasswordRequest   { new_password: string; confirm_password: string }
interface JwtClaims              { sub: string; roles: string[]; permissions: string[]; exp: number; jti: string }

// Users
interface UserResponse           { id: number; first_name: string; last_name: string; username: string;
                                   email: string; enabled: boolean; account_locked: boolean; roles: RoleResponse[] }
interface UpdateProfileRequest   { username?: string; email?: string }
interface UpdateUserRolesRequest { add?: number[]; remove?: number[] }

// Roles and permissions
interface PermissionResponse           { id: number; resource: string; action: string }
interface PermissionRequest            { resource: string; action: string }
interface RoleResponse                 { id: number; role_name: string; permissions: PermissionResponse[] }
interface RoleRequest                  { role_name: string }
interface UpdateRolePermissionsRequest { add?: number[]; remove?: number[] }

// Categories
interface CategoryRequest  { category_name: string }
interface CategoryResponse { id: number; category_name: string; created_at: string; updated_at: string;
                             products: ProductResponse[] }

// Products
interface ProductRequest   { category_id: number; product_name: string; unit_price: number; description?: string }
interface ProductResponse  { id: number; product_name: string; unit_price: number; description: string;
                             active: boolean; category_id: number; category_name: string;
                             images: ProductImageResponse[] }
interface ProductImageResponse { id: number; image_url: string; alt_text: string;
                                 is_primary: boolean; display_order: number }

// Customers
interface CustomerRequest          { first_name: string; last_name: string; telephone: string;
                                     email: string; address: string }
interface OrderedProductResponse   { order_id: number; product_id: number; product_name: string;
                                     unit_price: number; quantity: number; total: number }
interface CustomerResponse         { id: number; first_name: string; last_name: string; telephone: string;
                                     email: string; address: string;
                                     products: OrderedProductResponse[]; total: number }

// Orders
interface OrderRequest             { customer_id: number; product_id: number; quantity: number }
interface OrderStatusUpdateRequest { status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' }
interface OrderCustomerResponse    { id: number; first_name: string; last_name: string; telephone: string;
                                     email: string; address: string }
interface OrderItemResponse        { id: number; product_id: number; product_name: string;
                                     unit_price: number; quantity: number; subtotal: number }
interface OrderResponse            { id: number; order_number: string;
                                     status: 'PENDING' | 'CONFIRMED' | 'CANCELLED';
                                     customer: OrderCustomerResponse; product: ProductResponse;
                                     quantity: number; total_amount: number; items: OrderItemResponse[] }

// Cart
interface CartItemRequest       { product_id: number; quantity: number }
interface CartItemUpdateRequest { quantity: number }
interface CartItemResponse      { id: number; product_id: number; product_name: string;
                                  unit_price: number; quantity: number; subtotal: number }
interface CartResponse          { id: number; items: CartItemResponse[]; total: number }
```

Validation rules enforced by the backend (mirror them in the forms):

| Field                                        | Rule                                       |
|----------------------------------------------|--------------------------------------------|
| `email`                                      | Required, valid email format               |
| `username`                                   | Required, 3-50 characters                  |
| `password`, `new_password`                   | Required, at least 1 character             |
| `confirm_password`                           | Required, must match `password`            |
| `activation_code`                            | Required, exactly 6 digits                 |
| `role_name`                                  | Required (not blank)                       |
| `resource`, `action`                         | Required (not blank)                       |
| `category_name`, `product_name`, `address`   | Required (not blank)                       |
| `unit_price`                                 | Required, greater than 0                   |
| `category_id`, `customer_id`, `product_id`   | Required                                   |
| `telephone`                                  | Required, matches `^\+?[0-9()\-\s]{7,20}$` |
| `quantity`                                   | Required, integer, greater than 0          |
| `first_name`, `last_name`                    | Required (not blank)                       |

### Backend business rules the UI must respect

- Registration creates a **disabled** account; the user receives a 6-digit OTP by email and must
  activate before logging in. A **locked** account cannot log in either.
- The `login` 401 is the same for wrong email and wrong password: show the backend message, never redirect.
- `logout` starts server-side JWT blacklisting and immediately clears the local session, even if the call fails.
- An admin **cannot lock their own account** (`422`); disable that action on the current user's row.
- Deleting a role still assigned to users, or a permission still assigned to roles, returns `422`.
- Deleting a category that still has products returns `422`.
- `total_amount` is computed by the server; the UI may show a cart preview but always displays the server value.
- Updating a product can fail with `409` when changed concurrently: show the message, offer to reload.
- **Role and permission assignment** sends one PATCH with `{ add, remove }` arrays computed as the diff.

## Tech stack

| Component         | Choice                                                                                                       |
|-------------------|--------------------------------------------------------------------------------------------------------------|
| Framework         | **Vue 3**, `<script setup lang="ts">`, Composition API                                                       |
| Language          | TypeScript (strict mode, bundled with Vite)                                                                  |
| Bundler           | **Vite 6**                                                                                                   |
| HTTP              | **Axios** with two instances: `api` (Bearer token) and `publicApi` (no auth)                                 |
| Server state      | **@tanstack/vue-query v5** (`useQuery`, `useMutation`, `QueryClient`)                                        |
| Client state      | **Pinia** for the auth store (token, claims, roles, permissions)                                             |
| UI                | **Vuetify 3** (Material Design); all form fields use `variant="outlined"`                                    |
| Validation        | **Zod** for TypeScript type inference; `:rules` arrays on `v-form` fields for runtime validation              |
| Routing           | **Vue Router 4** (`createRouter`, `createWebHistory`, lazy routes, `beforeEach` navigation guards)           |
| Tests             | **Vitest** + **Vue Testing Library** + **MSW** (HTTP mocking)                                                |
| Lint / format     | ESLint (vue + typescript plugins), Prettier                                                                  |

## Branching strategy

| Branch                      | Role                                                                                              |
|-----------------------------|---------------------------------------------------------------------------------------------------|
| `master`                    | Stable code. No direct commits, only merges from `develop`.                                       |
| `develop`                   | Integration branch.                                                                               |
| `feature/core-architecture` | Project scaffold, Axios layer, interceptors, error handling, Vuetify theme, layout shell.         |
| `feature/auth`              | Registration, OTP activation, login, logout, password reset, session, profile, RBAC primitives.   |
| `feature/rbac`              | Administration of users, roles, permissions, and their assignments.                               |
| `feature/categories`        | Category list, detail and CRUD.                                                                   |
| `feature/products`          | Product list with filters and CRUD.                                                               |
| `feature/customers`         | Customer list, detail, customer orders page and CRUD.                                             |
| `feature/orders`            | Order list, order detail, cart checkout flow and CRUD.                                            |

## Project structure

Follows the **Vue 3 + Vuetify** community conventions: plugins at `src/plugins/`, Pinia stores at
`src/stores/`, shared composables at `src/composables/`, custom directives at `src/directives/`,
routed views at `src/views/` (top-level) and `features/<name>/views/` (feature-scoped).

```
vue-tutorial/
├── src/
│   ├── plugins/
│   │   ├── axios.ts         (api + publicApi instances, Bearer request interceptor, error response interceptor)
│   │   ├── vuetify.ts       (Vuetify theme, components and directives setup)
│   │   └── query.ts         (QueryClient + VueQueryPlugin registration)
│   ├── stores/
│   │   └── auth.ts          (Pinia: token, claims, roles, permissions, setToken, clearToken)
│   ├── router/
│   │   ├── index.ts         (createRouter with lazy feature routes)
│   │   └── guards.ts        (beforeEach guards: authenticated, role, permission)
│   ├── composables/
│   │   ├── useAuth.ts       (returns Pinia auth store slice)
│   │   ├── useHasRole.ts    (returns computed<boolean>)
│   │   ├── useHasPermission.ts (returns computed<boolean>)
│   │   └── usePagination.ts (page/size/sort state adapter)
│   ├── directives/
│   │   ├── role.ts          (v-role: removes element from DOM when user lacks the role)
│   │   ├── permission.ts    (v-permission: removes element from DOM when user lacks the permission)
│   │   └── index.ts         (registers both directives globally in main.ts)
│   ├── components/
│   │   ├── ui/              (PageHeader, EmptyState, ErrorBanner, LoadingSpinner, ConfirmDialog)
│   │   └── layout/
│   │       ├── Shell.vue    (v-navigation-drawer + v-app-bar + v-main + RouterView)
│   │       └── NotFound.vue
│   ├── views/               (top-level non-feature views: nothing here unless needed globally)
│   ├── utils/
│   │   ├── jwt.ts           (decodes JWT payload: sub, roles, permissions, exp, jti)
│   │   └── errorMapper.ts   (status + ProblemDetail -> AppError)
│   ├── types/
│   │   └── api.ts           (ApiResponse, PageResponse, ProblemDetail, AppError)
│   ├── features/
│   │   ├── auth/
│   │   │   ├── views/       (LoginView, RegisterView, ActivateAccountView, ForgotPasswordView,
│   │   │   │                  ResetPasswordView, ProfileView)
│   │   │   ├── components/  (presentational: LoginForm, RegisterForm...)
│   │   │   ├── composables/ (useAuthMutations.ts)
│   │   │   ├── service.ts   (Axios wrappers: login, register, activateAccount, logout, me...)
│   │   │   └── types.ts     (RegisterRequest, LoginRequest, AuthResponse...)
│   │   ├── users/
│   │   │   ├── views/
│   │   │   ├── components/
│   │   │   ├── composables/ (useUsers.ts + useUserMutations.ts)
│   │   │   ├── dialogs/     (EditUserDialog, ManageRolesDialog)
│   │   │   ├── service.ts
│   │   │   └── types.ts
│   │   ├── roles/
│   │   ├── permissions/
│   │   ├── categories/
│   │   ├── products/
│   │   ├── customers/
│   │   └── orders/
│   ├── App.vue              (RouterView only; plugins registered in main.ts)
│   └── main.ts              (createApp, Vuetify, Pinia, router, directives, VueQueryPlugin)
├── contracts/
│   ├── business.openapi.json (downloaded from /v3/api-docs, NEVER hand-edit)
│   └── API_CONTRACT.md
├── vite.config.ts           (proxy /api/v1 -> http://localhost:8080, path alias @)
└── package.json
```

Each `features/<name>/` folder contains:
- `views/` -- routed smart components (Vue Router convention for page components)
- `components/` -- presentational components specific to this feature
- `composables/` -- `use<Name>.ts` (useQuery wrapper) and `use<Name>Mutations.ts` (useMutation wrapper)
- `dialogs/` -- create/update forms via Vuetify `v-dialog`
- `service.ts` -- the Axios wrappers for this resource (a single file, not a directory)
- `types.ts` -- request and response interfaces (a single file, not a directory)

## Working with the REST API

- **One base URL.** `import.meta.env.VITE_API_BASE_URL` proxied to `http://localhost:8080` via
  `vite.config.ts`. Never hard-code the host.
- **Two Axios instances in `src/plugins/axios.ts`.** `api` adds `Authorization: Bearer <token>` via
  a request interceptor; `publicApi` sends no auth header. The error response interceptor is wired
  to `api` and converts every `AxiosError` into an `AppError` via `src/utils/errorMapper.ts`.
- **One service per resource.** Each `features/<name>/service.ts` is the only file that calls
  Axios for that resource. Components never call Axios directly.
- **Unwrap the envelope in the service.** Every service function returns `res.data.data`; components
  never see `ApiResponse`. Paginated endpoints return `PageResponse<T>`.
- **TanStack Query wrappers in `composables/`.** Each `use<Name>.ts` wraps `useQuery`; each
  `use<Name>Mutations.ts` wraps `useMutation`. The `queryKey` includes filter parameters.
  Mutations invalidate the relevant key on success.
- **Query parameters.** Plain objects passed to Axios `params`; strip falsy values (`''`, `null`,
  `undefined`) before sending.

## Authentication and RBAC

### The access model

- A user has **roles**; a role has **permissions**.
- A role is `role_name` (e.g. `ADMIN`). A permission is `resource:action` (e.g. `PRODUCT:WRITE`).
- The JWT carries: `sub`, `jti`, `roles`, `permissions`, `iat`, `exp`.

### Session

- `login` returns `access_token`. With Remember me selected (the default), store it in
  `localStorage`; otherwise, store it in `sessionStorage` for the current tab. A tab-scoped
  session does not remove a persistent session shared with other tabs. New tabs can still
  restore that persistent session. Signing out suppresses persistent fallback in the current
  tab so another account is not restored there automatically. If the browser blocks the tab
  state needed to prevent unsafe account restoration, a new sign-in is rejected with an error.
- `src/utils/jwt.ts` decodes the payload (base64url -> JSON, no signature check) into
  `{ sub, roles, permissions, exp, jti }`.
- `src/stores/auth.ts` (Pinia) exposes: `token`, `claims`, `roles`, `permissions`, `isAuthenticated`,
  `isAdmin`, `setToken`, `clearToken`.
- **Roles and permissions come from JWT claims**, not from `/auth/me`.
- On app start (`App.vue` `onMounted`), if a stored token is still valid (check `exp`), rebuild
  the session and call `/auth/me` with a 10-second timeout; protected content is withheld
  until verification completes. If the call fails, clear the session and return to login.
- On `401`, clear the session, redirect to `/login?returnUrl=<path>`.
- `logout` starts a bounded backend revocation request and clears the local session immediately,
  even if the request fails.

### Sending the token

- The `api` Axios instance in `src/plugins/axios.ts` adds `Authorization: Bearer <token>` via a
  request interceptor when a valid token exists.

### RBAC primitives

| Primitive                                         | Use                                                                                        |
|---------------------------------------------------|--------------------------------------------------------------------------------------------|
| `useAuth()` composable                            | Returns the Pinia auth store slice.                                                         |
| `useHasRole(role)` composable                     | Returns a `computed<boolean>` for the given role.                                           |
| `useHasPermission(permission)` composable         | Returns a `computed<boolean>` for the given `RESOURCE:ACTION` permission.                   |
| `v-role="'ADMIN'"` directive                      | Removes the element from the DOM when the user does not hold that role.                     |
| `v-permission="'PRODUCT:WRITE'"` directive        | Removes the element when the user does not hold that permission.                            |
| `authenticated` guard (in `router/guards.ts`)     | Redirects to `/login?returnUrl=<path>` when unauthenticated.                                |
| `role('ADMIN')` guard (in `router/guards.ts`)     | Redirects to the "not allowed" view when user does not hold the required role.              |

### Authorization rules

| Area                                                            | Rule                                                                      |
|-----------------------------------------------------------------|---------------------------------------------------------------------------|
| Register, activate, login, forgot/reset password                | Public                                                                    |
| Categories and products (read)                                  | Public                                                                    |
| Customers and orders (read)                                     | Authenticated: `authenticated` guard on the route                        |
| Create, update, delete: categories, products, customers, orders | `v-role="'ADMIN'"` on action buttons                                      |
| Administration (users, roles, permissions)                      | `role('ADMIN')` guard on routes; nav entry hidden via `v-role`            |
| Own profile read                                                | Any authenticated user                                                    |
| Own profile update                                              | `role('ADMIN')`; the API contract marks `PUT /users/{id}` ADMIN-only      |

## Error handling

- `src/plugins/axios.ts` wires an error response interceptor to the `api` instance. It calls
  `src/utils/errorMapper.ts` to convert every `AxiosError` into `AppError { kind, status, message, fieldErrors? }`.
- Mapping: `400` -> `VALIDATION`, `401` -> `UNAUTHENTICATED`, `403` -> `FORBIDDEN`, `404` ->
  `NOT_FOUND`, `409` -> `CONFLICT`, `422` -> `BUSINESS_RULE`, `5xx` -> `SERVER`, `0` -> `NETWORK`.
- Behavior per kind:
  - `VALIDATION`: map `fieldErrors` onto individual fields' `:error-messages`; show remaining
    message in a `v-alert`; dialog stays open.
  - `UNAUTHENTICATED`: `clearToken()` + redirect to `/login?returnUrl=<path>`. **Exception:** 401
    from `POST /api/v1/auth/login` shows the message in a `v-alert` on the form, never redirects.
  - `FORBIDDEN`: snackbar notification via the `useSnackbar` composable.
  - `NOT_FOUND`: not-found state on detail views; close edit dialog with a message.
  - `CONFLICT` (`409`): show message in a `v-alert`, keep the dialog open, offer to reload.
  - `BUSINESS_RULE` (`422`): show backend message in a `v-alert`; dialog stays open.
  - `SERVER` / `NETWORK`: generic message with retry.
- Every list and detail view has three explicit states: loading, error (with retry), empty.

## Forms

- Vuetify `v-form` with `:rules` arrays on each field for runtime validation.
- Zod schema per form for TypeScript type inference; `z.infer<typeof schema>` types the initial
  `reactive({})` value. Zod is **not** used as the runtime validator; Vuetify rules are.
- `const form = ref<InstanceType<typeof VForm>>()` -- call `await form.value?.validate()` before
  submitting; submit only if `valid` is `true`.
- Dialog disables the submit button while the mutation is pending (`isPending.value`).
- Backend `fieldErrors` (from 400) are set on individual fields via `:error-messages`; dialog stays open.
- `422`: show backend message in a `v-alert` at the top of the form; dialog stays open.

## Testing strategy

| Layer           | Tool                                              | What it verifies                                                                        |
|-----------------|---------------------------------------------------|-----------------------------------------------------------------------------------------|
| Services        | Vitest + MSW + `renderHook` with QueryClient      | Method, URL, params, body; envelope unwrap; error propagation.                          |
| Axios + mapper  | Vitest + MSW                                      | Bearer token added by `api`; each HTTP status maps to the right `AppError.kind`.        |
| Auth store      | Vitest + `setActivePinia(createPinia())`          | `setToken` decodes and persists; `clearToken` wipes state; `isAuthenticated` checks `exp`. |
| RBAC primitives | Vue Testing Library                               | Guards redirect or pass through; directives show or hide the element.                   |
| Composables     | `renderHook` from `@testing-library/vue`          | `useHasRole`, `useHasPermission`, pagination state transitions.                         |
| Components      | Vue Testing Library + `userEvent` + MSW           | Loading / error / empty / data states; form validation; dialog behavior.                |

Test files follow the `*.spec.ts` / `*.spec.vue` convention and live next to the code.

## feature/core-architecture

### Tasks

- [x] `vite.config.ts` -- proxy `/api/v1` to `http://localhost:8080`; path alias `@`
- [x] `src/types/api.ts` -- `ApiResponse`, `PageResponse`, `ProblemDetail`, `AppError`
- [x] `src/utils/jwt.ts` -- decode JWT payload (no signature check); tests for `roles`, `permissions`, `exp`
- [x] `src/utils/errorMapper.ts` -- maps status codes and `ProblemDetail` to `AppError`; tests for every kind
- [x] `src/plugins/axios.ts` -- `api` (Bearer token interceptor) + error response interceptor + `publicApi` (no auth); tests that Bearer is added only to `api`
- [x] `src/plugins/vuetify.ts` -- Vuetify theme, component defaults, icons
- [x] `src/plugins/query.ts` -- `QueryClient` with global defaults; exports `VueQueryPlugin`
- [x] `src/stores/auth.ts` -- Pinia: `setToken` (decode + persist), `clearToken`, `isAuthenticated`, `isAdmin`, `hasRole`, `hasPermission`; tests for every action
- [x] `src/composables/useAuth.ts` -- returns the Pinia auth store slice
- [x] `src/composables/useHasRole.ts` -- returns `computed<boolean>` from `authStore.roles`
- [x] `src/composables/useHasPermission.ts` -- returns `computed<boolean>` from `authStore.permissions`
- [x] `src/composables/usePagination.ts` -- `page`, `size`, `sort` state; resets page on filter change
- [x] `src/router/guards.ts` -- `authenticated`, `role(name)`, `permission(name)` guard factories; tests for redirect and pass-through
- [x] `src/router/index.ts` -- `createRouter` with lazy feature routes; guards registered via `beforeEach`; route `meta` for required role / permission
- [x] `src/directives/role.ts` -- `v-role` custom directive; tests for DOM removal/restore
- [x] `src/directives/permission.ts` -- `v-permission` custom directive; tests
- [x] `src/directives/index.ts` -- registers both directives globally
- [x] `src/components/ui/LoadingSpinner.vue`
- [x] `src/components/ui/ErrorBanner.vue` -- error state with a retry emit
- [x] `src/components/ui/EmptyState.vue`
- [x] `src/components/ui/PageHeader.vue` -- title + optional `#actions` slot
- [x] `src/components/ui/ConfirmDialog.vue` -- reusable confirm via Vuetify `v-dialog`
- [x] `src/components/layout/Shell.vue` -- `v-navigation-drawer` + `v-app-bar` + `v-main` + `RouterView`; "Administration" section hidden via `v-role`; user menu with logout
- [x] `src/components/layout/NotFound.vue` -- 404 view
- [x] `src/App.vue` -- `RouterView` only; session restore on `onMounted`
- [x] `src/main.ts` -- `createApp`, Vuetify, Pinia, router, directives, `VueQueryPlugin`

## feature/auth

Depends on `feature/core-architecture`.

### Screens

| Route                           | Operation                           | Behavior                                                                                                     |
|---------------------------------|-------------------------------------|--------------------------------------------------------------------------------------------------------------|
| `/login`                        | `POST /api/v1/auth/login`           | Email + password; 401 shows backend message in `v-alert`, never redirects; on success navigate to returnUrl or `/categories`. |
| `/register`                     | `POST /api/v1/auth/register`        | 6 fields; on success navigate to `/activate-account`.                                                         |
| `/activate-account`             | `POST /api/v1/auth/activate-account`| Email + 6-digit OTP; 400 shown in `v-alert`; success navigates to `/login`.                                  |
| `/forgot-password`              | `POST /api/v1/auth/forgot-password` | Email only; always show neutral confirmation.                                                                 |
| `/reset-password?token=`        | `POST /api/v1/auth/reset-password`  | New password + confirm; token from query string; success navigates to `/login`.                               |
| `/profile` (authenticated)      | `GET /auth/me`, `PUT /users/{id}`   | Account info + JWT roles/permissions; ADMIN users can edit username and email as required by the API contract. |

### Tasks

- [x] `src/features/auth/types.ts` -- `RegisterRequest`, `ActivateAccountRequest`, `LoginRequest`, `AuthResponse`, `ForgotPasswordRequest`, `ResetPasswordRequest`
- [x] `src/features/auth/service.ts` -- `login`, `register`, `activateAccount`, `logout`, `forgotPassword`, `resetPassword`, `me`; uses `publicApi` for public endpoints, `api` for logout and me
- [x] `src/features/auth/composables/useAuthMutations.ts` -- `useMutation` wrappers for every auth operation
- [x] `src/features/auth/views/LoginView.vue` -- Vuetify `v-form`; inline 401 `v-alert`; returnUrl redirect
- [x] `src/features/auth/views/RegisterView.vue` -- 6-field form; password-match cross-field rule
- [x] `src/features/auth/views/ActivateAccountView.vue` -- email + 6-digit OTP `v-text-field`; 400 shown in `v-alert`
- [x] `src/features/auth/views/ForgotPasswordView.vue` -- email form; always shows success after submit
- [x] `src/features/auth/views/ResetPasswordView.vue` -- new_password + confirm; reads `?token=`
- [x] `src/features/auth/views/ProfileView.vue` -- current user info, JWT roles/permissions, ADMIN-only edit action
- [x] `src/features/auth/dialogs/EditProfileDialog.vue` -- username + email fields; maps 422 errors
- [x] `src/features/auth/auth.routes.ts` -- public auth routes + protected `/profile` route
- [x] Tests: login 401 inline error (not a redirect), register 400 field mapping, JWT decoding, session restore, logout clears state when call fails, authenticated guard redirect

## feature/rbac

Depends on `feature/auth`. All routes use the `role('ADMIN')` guard.

### Screens

| Route            | Operations                                                                                |
|------------------|-------------------------------------------------------------------------------------------|
| `/users`         | Paginated table; edit dialog; lock/unlock; delete with confirm; "Manage roles" dialog     |
| `/roles`         | Paginated table; create/edit dialog; delete with confirm; "Manage permissions" dialog     |
| `/permissions`   | Paginated table; create dialog; delete with confirm                                       |

### Tasks

- [x] `src/features/users/types.ts` -- `UserResponse`, `UpdateProfileRequest`, `UpdateUserRolesRequest`
- [x] `src/features/users/service.ts` -- `getAll`, `getById`, `update`, `delete`, `lock`, `unlock`, `updateRoles`
- [x] `src/features/users/composables/useUsers.ts` -- `useQuery` wrappers
- [x] `src/features/users/composables/useUserMutations.ts` -- `useMutation` wrappers
- [x] `src/features/users/views/UsersView.vue` -- paginated table; lock/unlock; delete with confirm; `v-role` gating; cannot lock own account
- [x] `src/features/users/dialogs/EditUserDialog.vue` -- username + email; maps 422
- [x] `src/features/users/dialogs/ManageRolesDialog.vue` -- current roles from `GET /users/{id}`; all roles as `v-checkbox`; diff `{ add, remove }` via `PATCH /users/{id}/roles`; Save disabled when diff is empty
- [x] `src/features/roles/types.ts` -- `RoleResponse`, `RoleRequest`, `UpdateRolePermissionsRequest`
- [x] `src/features/roles/service.ts` -- `getAll`, `create`, `update`, `delete`, `updatePermissions`
- [x] `src/features/roles/composables/useRoles.ts`
- [x] `src/features/roles/composables/useRoleMutations.ts`
- [x] `src/features/roles/views/RolesView.vue` -- paginated table; create/edit; delete; "Manage permissions" dialog; 422 on delete shown in `v-alert`
- [x] `src/features/roles/dialogs/RoleFormDialog.vue`
- [x] `src/features/roles/dialogs/ManagePermissionsDialog.vue` -- all permissions as `v-checkbox`; diff via `PATCH /roles/{roleId}/permissions`
- [x] `src/features/permissions/types.ts`
- [x] `src/features/permissions/service.ts`
- [x] `src/features/permissions/composables/usePermissions.ts`
- [x] `src/features/permissions/composables/usePermissionMutations.ts`
- [x] `src/features/permissions/views/PermissionsView.vue`
- [x] `src/features/permissions/dialogs/PermissionFormDialog.vue`
- [x] `src/features/rbac/rbac.routes.ts` -- routes with `role('ADMIN')` guard in `meta`
- [x] Tests: `ManageRolesDialog` diff logic and PATCH payload, own-account lock disabled, 422 display on delete, guard redirect

## feature/categories

Depends on `feature/core-architecture`.

| Operation                | Screen / action                                   |
|--------------------------|---------------------------------------------------|
| `GET /categories`        | Paginated table (public)                          |
| `GET /categories/{id}`   | Detail view listing the category and its products |
| `POST /categories`       | Create dialog, ADMIN only                         |
| `PUT /categories/{id}`   | Edit dialog, ADMIN only                           |
| `DELETE /categories/{id}`| Delete with confirm, ADMIN only                   |

### Tasks

- [x] `src/features/categories/types.ts`
- [x] `src/features/categories/service.ts` -- `getAll`, `getById`, `create`, `update`, `delete`
- [x] `src/features/categories/composables/useCategories.ts`
- [x] `src/features/categories/composables/useCategoryMutations.ts`
- [x] `src/features/categories/views/CategoriesView.vue` -- paginated table; loading/error/empty states
- [x] `src/features/categories/views/CategoryDetailView.vue` -- detail card + products table
- [x] `src/features/categories/dialogs/CategoryFormDialog.vue`
- [x] `src/features/categories/categories.routes.ts`
- [x] Tests: list states, dialog validation and error display, delete 422 path

## feature/products

Depends on `feature/categories`.

| Operation               | Screen / action                                                      |
|-------------------------|----------------------------------------------------------------------|
| `GET /products`         | Paginated table with filters: category, name, min price, max price   |
| `GET /products/{id}`    | Detail view                                                          |
| `POST /products`        | Create dialog, ADMIN only                                            |
| `PUT /products/{id}`    | Edit dialog, ADMIN only                                              |
| `DELETE /products/{id}` | Delete with confirm, ADMIN only                                      |

### Tasks

- [x] `src/features/products/types.ts`
- [x] `src/features/products/service.ts` -- `getAll` (with filters), `getById`, `create`, `update`, `delete`
- [x] `src/features/products/composables/useProducts.ts`
- [x] `src/features/products/composables/useProductMutations.ts`
- [x] `src/features/products/views/ProductsView.vue` -- filter bar (`v-select` for category, `v-text-field` debounced for name, min/max price); any change resets page to 0; empty filters not sent
- [x] `src/features/products/views/ProductDetailView.vue`
- [x] `src/features/products/dialogs/ProductFormDialog.vue` -- category `v-select` loaded from service; `409` keeps dialog open, offer reload
- [x] `src/features/products/products.routes.ts`
- [x] Tests: filter parameters, empty filters omitted, 409 handling

## feature/customers

Depends on `feature/core-architecture`.

| Operation                     | Screen / action                                                           |
|-------------------------------|---------------------------------------------------------------------------|
| `GET /customers`              | Paginated table with name search                                          |
| `GET /customers/{id}`         | Detail: customer info + ordered products                                  |
| `GET /customers/{id}/orders`  | Customer orders view: paginated `OrderResponse` for one customer          |
| `POST /customers`             | Create dialog, ADMIN only                                                 |
| `PUT /customers/{id}`         | Edit dialog, ADMIN only                                                   |
| `DELETE /customers/{id}`      | Delete with confirm, ADMIN only                                           |

### Tasks

- [x] `src/features/customers/types.ts` -- `CustomerRequest`, `CustomerResponse`, `OrderedProductResponse`
- [x] `src/features/customers/service.ts` -- `getAll`, `getById`, `getOrders`, `create`, `update`, `delete`
- [x] `src/features/customers/composables/useCustomers.ts`
- [x] `src/features/customers/composables/useCustomerMutations.ts`
- [x] `src/features/customers/views/CustomersView.vue` -- name search (debounced); "View orders" navigates to customer orders view
- [x] `src/features/customers/views/CustomerDetailView.vue` -- info card; `products` table; `total`; link to customer orders
- [x] `src/features/customers/views/CustomerOrdersView.vue` -- paginated orders for one customer; "View details" navigates to order detail
- [x] `src/features/customers/dialogs/CustomerFormDialog.vue` -- telephone regex; 422 shown in `v-alert`
- [x] `src/features/customers/customers.routes.ts`
- [x] Tests: search parameter, 422 display, customer orders pagination

## feature/orders

Depends on `feature/products` and `feature/customers`.

| Operation                    | Screen / action                                                                              |
|------------------------------|----------------------------------------------------------------------------------------------|
| `GET /orders`                | Paginated flat table of all orders                                                           |
| `GET /orders/{id}`           | Detail: order_number, status chip, customer info, items, total_amount                        |
| `POST /orders`               | Create: add to cart (`POST /cart/items`), then checkout (`POST /orders`, no body)            |
| `PUT /orders/{id}`           | Edit dialog: direct `PUT` with `OrderRequest`, ADMIN only                                   |
| `DELETE /orders/{id}`        | Delete with confirm, ADMIN only                                                              |
| `PATCH /orders/{id}/status`  | Status update dialog (PENDING / CONFIRMED / CANCELLED), ADMIN only                          |

### Tasks

- [x] `src/features/orders/types.ts` -- `OrderRequest`, `OrderStatusUpdateRequest`, `OrderResponse`, `OrderItemResponse`, `OrderCustomerResponse`, `CartItemRequest`, `CartItemUpdateRequest`, `CartItemResponse`, `CartResponse`
- [x] `src/features/orders/cart.service.ts` -- `getCart`, `addItem`, `updateItem`, `removeItem`, `clearCart`
- [x] `src/features/orders/service.ts` -- `getOrders`, `getOrder`, `checkout` (POST with no body), `updateOrder`, `deleteOrder`, `updateStatus`
- [x] `src/features/orders/composables/useCart.ts` -- current session's cart
- [x] `src/features/orders/composables/useOrders.ts`
- [x] `src/features/orders/composables/useOrderMutations.ts`
- [x] `src/features/orders/views/OrdersView.vue` -- flat paginated `v-data-table-server`; status `v-chip`; "View details" navigates to order detail
- [x] `src/features/orders/views/OrderDetailView.vue` -- order_number heading, status `v-chip` (PENDING=amber / CONFIRMED=green / CANCELLED=red), customer `v-card` with link to customer orders, items `v-table`, total_amount
- [x] `src/features/orders/dialogs/OrderFormDialog.vue` -- create: `v-select` product + quantity, POST to cart, preview cart total, POST checkout, display server `total_amount`; edit: direct PUT
- [x] `src/features/orders/dialogs/OrderStatusDialog.vue` -- `v-select` (PENDING / CONFIRMED / CANCELLED); `PATCH /orders/{id}/status`; ADMIN only
- [x] `src/features/orders/orders.routes.ts`
- [x] Tests: `service.ts` checkout sends no body, `addToCart`, form validation, status update, `total_amount` from server

## Order of work

1. `feature/core-architecture` -> `develop`
2. `feature/auth` -> `develop`
3. `feature/rbac` -> `develop`
4. `feature/categories` -> `develop`
5. `feature/products` -> `develop`
6. `feature/customers` -> `develop`
7. `feature/orders` -> `develop`
8. `develop` -> `master`

## Code conventions

- **`<script setup lang="ts">` on every component.** Never Options API, never `defineComponent()`.
- **Smart / dumb split.** Views contain TanStack Query composables and pass props down;
  presentational components in `components/` receive props and emit events. No data fetching
  inside dumb components.
- **Components never import Axios directly.** Always through the feature's `service.ts`.
- **Services never contain UI logic.** No snackbar calls, no `useRouter().push()`, no component imports.
- **TanStack Query wrappers live in `composables/` at the feature level.** `use<Name>.ts` and
  `use<Name>Mutations.ts` live alongside the view, not in a global composables folder.
- **Authorization via RBAC primitives.** Use `useHasRole`, `v-role`, guards in `router/guards.ts`.
  Never compare role strings ad hoc in views.
- **No `any`.** No non-null assertions (`!`). Treat strict TypeScript errors as bugs.
- **Models mirror the API JSON**, snake_case included.
- **All `v-text-field`, `v-select`, `v-textarea` use `variant="outlined"`.** Add
  `.full-width { width: 100% }` in dialog `<style scoped>` sections.
- **Dialogs stay open on error.** `VALIDATION` or `BUSINESS_RULE` never closes the dialog.
- **JSDoc on every exported function and composable.** Multi-line, explaining WHY, with `@param` / `@returns`.
- **Pedagogical inline comments** above non-obvious expressions.
  Good: `// Vue 3 reactivity: ref() wraps a primitive so the template re-renders on change`
  Bad: `// this sets the value`
- **One file per commit.** A file and its test can share one commit.
- **One dependency per commit.** Body explains the package and why it was chosen.
- **Commit immediately** after each file is finished.
- Conventional Commits. No em dashes. English only. Body required (2-3 paragraphs).

## Concepts covered

### HTTP and REST
- Consuming a REST API with Axios; `ApiResponse<T>` / `PageResponse<T>` envelope pattern
- Two Axios instances: `api` (authenticated) and `publicApi` (unauthenticated)
- Axios request and response interceptors registered in `src/plugins/axios.ts`
- Query parameter construction; omitting empty filters

### Authentication and session
- JWT decode (no library): base64url -> JSON, claims, expiry check
- `localStorage` or tab-scoped `sessionStorage` for the token; session restore at startup
- Pinia `auth.ts` as single source of truth; `setActivePinia` for test isolation

### Server state
- TanStack Query `useQuery`: loading / error / data states
- TanStack Query `useMutation` with query invalidation
- `queryKey` design; filter-driven re-fetch
- Collocating service function and query wrappers in the feature folder

### Routing
- Vue Router 4 `createRouter`, `createWebHistory`, lazy route imports
- `beforeEach` navigation guards: `authenticated`, `role(name)`, `permission(name)`
- Route `meta` for declarative access control
- Return-URL pattern

### Forms
- Vuetify `v-form` with `:rules` arrays and `validate()` before submit
- Zod for TypeScript type inference; inline rule functions for Vuetify runtime validation
- Cross-field validation as a custom rule function
- Backend `fieldErrors` mapped onto individual fields' `:error-messages`

### RBAC UI
- JWT claims as source of truth for roles/permissions
- `v-role` and `v-permission` custom directives for declarative DOM visibility
- `beforeEach` guards for route-level access control
- Diff-based PATCH for assignment changes

### Error handling
- `ProblemDetail` and `AppError` taxonomy
- Handling `409` and `422` without closing dialogs
- Three explicit view states: loading, error, empty

### Testing
- MSW for HTTP mocking in Vitest
- `renderHook` from `@testing-library/vue` for composable testing
- `setActivePinia(createPinia())` for Pinia store isolation in tests

## How to follow this tutorial

1. Start the backend:
   ```bash
   cd spring-boot-tutorial
   docker-compose up
   ```
2. Clone and check out `develop`:
   ```bash
   git clone https://github.com/EdgarEldy/vue-tutorial.git
   cd vue-tutorial && git checkout develop && npm install
   ```
3. Run:
   ```bash
   npm run dev     # http://localhost:5173
   ```
4. Follow the branches in order. Quality gates before every merge: `npm run lint`, `npm test`,
   `npm run build`.
