# API Contract

> **Source**: Generated from `contracts/business.openapi.json` (downloaded from
> `http://localhost:8080/v3/api-docs`, backend `spring-boot-tutorial`).
> Run `/contract-sync` once the backend is running to refresh the spec.

---

## Single backend

| Item | Value |
|---|---|
| Base URL (env) | `import.meta.env.VITE_API_BASE_URL` = `/api/v1` |
| Auth header | `Authorization: Bearer <token>` |
| JWT lifetime | configurable; `expires_in` seconds returned in `AuthResponse` |
| Refresh token | opaque string in `AuthResponse.refresh_token`; sent as `Authorization: Bearer <refresh>` to `POST /api/v1/auth/refresh-token` |
| Response envelope | `ApiResponse<T>` |
| Paginated lists | `data` is `PageResponse<T>` |
| Errors | `success: false`, `message`, `data` is `ProblemDetail` |
| Validation errors | `ProblemDetail` + `fieldErrors: Record<string, string>` |
| JSON naming | snake_case (`unit_price`, `role_name`, `account_locked`) |
| Pagination params | `page` (0-based), `size`, `sort` (e.g. `productName,asc`) |

### Shared TypeScript models

```ts
interface ApiResponse<T>  { success: boolean; message: string; data: T; timestamp: string }
interface PageResponse<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number }
interface ProblemDetail   { type?: string; title: string; status: number; detail: string; instance: string;
                            fieldErrors?: Record<string, string> }
```

### Error codes

| HTTP | AppError.kind | UI behaviour |
|---|---|---|
| 400 | `VALIDATION` | Map fieldErrors onto form fields; show message inline; dialog stays open |
| 401 | `UNAUTHENTICATED` | Clear session, redirect to `/login` with returnUrl. **Exception**: 401 from `POST /api/v1/auth/login` -> show message on the login form |
| 403 | `FORBIDDEN` | Show toast notification |
| 404 | `NOT_FOUND` | Not-found state on detail pages; "item no longer exists" in edit dialogs |
| 409 | `CONFLICT` | Show message, offer to reload (product modified elsewhere) |
| 422 | `BUSINESS_RULE` | Show backend message inline; keep dialog/row as-is |
| 5xx | `SERVER` | Generic message + retry |
| 0 | `NETWORK` | "Unable to connect" + retry |

### JWT claims

```ts
interface JwtClaims {
  sub:         string;    // username (not email)
  roles:       string[];  // uppercase role names, e.g. ['ADMIN']
  permissions: string[];  // RESOURCE:ACTION strings, e.g. ['PRODUCT:READ']
  exp:         number;    // Unix timestamp (seconds)
  jti:         string;    // token ID (server-side blacklist key)
}
```

---

## Auth endpoints (`/api/v1/auth`)

| Method | Path | Body | Access | Notes |
|---|---|---|---|---|
| POST | `/api/v1/auth/register` | `RegisterRequest` | Public | Creates disabled account; sends 6-digit OTP by email; returns `UserResponse`; 422 if username/email taken |
| POST | `/api/v1/auth/activate-account` | `ActivateAccountRequest` | Public | Activates account with OTP; returns `UserResponse`; 400 on invalid/expired code |
| POST | `/api/v1/auth/login` | `LoginRequest` | Public | Returns `AuthResponse`; 401 for wrong credentials, locked or disabled account |
| POST | `/api/v1/auth/logout` | -- | Authenticated | Blacklists JWT server-side via `Authorization` header; call even if token is locally discarded |
| POST | `/api/v1/auth/refresh-token` | -- | Authenticated (refresh) | Pass refresh token as `Authorization: Bearer <refresh>`; returns new `AuthResponse` |
| GET | `/api/v1/auth/me` | -- | Authenticated | Returns `UserResponse` |
| POST | `/api/v1/auth/forgot-password` | `ForgotPasswordRequest` | Public | Sends reset link by email; always 200 |
| POST | `/api/v1/auth/reset-password?token=` | `ResetPasswordRequest` | Public | Token is a **query param**; body has `new_password` + `confirm_password`; 400 on invalid/expired token |

**Models:**

```ts
interface RegisterRequest        { first_name: string; last_name: string; username: string; email: string; password: string; confirm_password: string }
interface ActivateAccountRequest { email: string; activation_code: string }  // activation_code is a 6-digit numeric OTP
interface LoginRequest           { email: string; password: string }
interface AuthResponse           { access_token: string; token_type: string; refresh_token: string; expires_in: number }
interface ForgotPasswordRequest  { email: string }
interface ResetPasswordRequest   { new_password: string; confirm_password: string }
```

> **Activation flow**: after `POST /register`, the user receives a 6-digit code by email.
> The `ActivatePage` shows two fields: email + activation code. It calls `POST /activate-account`.

---

## Users endpoints (`/api/v1/users`) -- ADMIN required

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/v1/users` | -- | Paginated; params: `page`, `size`, `sort` |
| GET | `/api/v1/users/{id}` | -- | Detail with roles and permissions |
| PUT | `/api/v1/users/{id}` | `UpdateProfileRequest` | Updates username and/or email; 422 if already in use |
| DELETE | `/api/v1/users/{id}` | -- | |
| PATCH | `/api/v1/users/{id}/lock` | -- | Returns `UserResponse`; 422 if locking own account |
| PATCH | `/api/v1/users/{id}/unlock` | -- | Returns `UserResponse` |
| PATCH | `/api/v1/users/{id}/roles` | `UpdateUserRolesRequest` | Adds and removes roles in one call; returns the updated `UserResponse` |

**Models:**

```ts
interface UserResponse           { id: number; first_name: string; last_name: string; username: string; email: string;
                                   enabled: boolean; account_locked: boolean; roles: RoleResponse[] }
interface UpdateProfileRequest   { username?: string; email?: string }
interface UpdateUserRolesRequest { add?: number[]; remove?: number[] }  // role ids
```

---

## Roles endpoints (`/api/v1/roles`) -- ADMIN required

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/v1/roles` | -- | **Paginated** (`PageResponse<RoleResponse>`); pass `size=1000` to load all |
| POST | `/api/v1/roles` | `RoleRequest` | |
| PUT | `/api/v1/roles/{id}` | `RoleRequest` | |
| DELETE | `/api/v1/roles/{id}` | -- | 422 if still assigned to users |
| PATCH | `/api/v1/roles/{roleId}/permissions` | `UpdateRolePermissionsRequest` | Adds and removes permissions in one call; returns the updated `RoleResponse` |

**Models:**

```ts
interface PermissionResponse           { id: number; resource: string; action: string }
interface PermissionRequest            { resource: string; action: string }
interface RoleResponse                 { id: number; role_name: string; permissions: PermissionResponse[] }
interface RoleRequest                  { role_name: string }
interface UpdateRolePermissionsRequest { add?: number[]; remove?: number[] }  // permission ids
```

---

## Permissions endpoints (`/api/v1/permissions`) -- ADMIN required

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/v1/permissions` | -- | **Paginated** (`PageResponse<PermissionResponse>`); pass `size=1000` to load all |
| POST | `/api/v1/permissions` | `PermissionRequest` | |
| DELETE | `/api/v1/permissions/{id}` | -- | 422 if still assigned to a role |

---

## Partial updates with add / remove

Applies to `PATCH /api/v1/users/{id}/roles` and `PATCH /api/v1/roles/{roleId}/permissions`.

| Rule | Result |
|---|---|
| Body is `{ "add": [...], "remove": [...] }`; both fields are optional | -- |
| Both lists empty or missing | 400 |
| The same id present in `add` and in `remove` | 400 |
| Adding an id that is already assigned, or removing one that is not | No error, no effect |
| Unknown id (user, role or permission) | 404, and nothing is modified |

The UI sends only the differences: `add` holds the newly checked ids, `remove` the unchecked ones.

---

## Categories (`/api/v1/categories`)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/api/v1/categories` | Public | Paginated; `products` is empty in the list |
| GET | `/api/v1/categories/{id}` | Public | Detail with `products` filled |
| POST | `/api/v1/categories` | ADMIN | Body `CategoryRequest`; 201 |
| PUT | `/api/v1/categories/{id}` | ADMIN | Body `CategoryRequest` |
| DELETE | `/api/v1/categories/{id}` | ADMIN | 422 if category still has products |

**Models:**

```ts
interface CategoryRequest  { category_name: string }
interface CategoryResponse { id: number; category_name: string; created_at: string; updated_at: string;
                             products: ProductResponse[] }
```

---

## Products (`/api/v1/products`)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/api/v1/products` | Public | Paginated; filters: `categoryId`, `productName`, `minPrice`, `maxPrice`; `sort` |
| GET | `/api/v1/products/{id}` | Public | Detail |
| POST | `/api/v1/products` | ADMIN | Body `ProductRequest`; 404 if category not found |
| PUT | `/api/v1/products/{id}` | ADMIN | Body `ProductRequest`; 409 on concurrent modification |
| DELETE | `/api/v1/products/{id}` | ADMIN | |

**Models:**

```ts
interface ProductRequest  { category_id: number; product_name: string; unit_price: number; description?: string }
interface ProductResponse { id: number; product_name: string; unit_price: number; description: string;
                            active: boolean; category_id: number; category_name: string;
                            images: ProductImageResponse[] }
interface ProductImageResponse { id: number; image_url: string; alt_text: string;
                                 is_primary: boolean; display_order: number }
```

---

## Customers (`/api/v1/customers`)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/api/v1/customers` | Authenticated | Paginated; optional `search` by name; each customer carries its `products` and `total` |
| GET | `/api/v1/customers/{id}` | Authenticated | Detail; `products` and `total` filled |
| GET | `/api/v1/customers/{id}/orders` | Authenticated | Paginated `OrderResponse`; 404 if customer not found |
| POST | `/api/v1/customers` | ADMIN | Body `CustomerRequest`; email must be unique |
| PUT | `/api/v1/customers/{id}` | ADMIN | Body `CustomerRequest` |
| DELETE | `/api/v1/customers/{id}` | ADMIN | |

**Models:**

```ts
interface CustomerRequest  { first_name: string; last_name: string; telephone: string; email: string; address: string }
interface CustomerResponse { id: number; first_name: string; last_name: string; telephone: string;
                             email: string; address: string; products: OrderedProductResponse[]; total: number }
interface OrderedProductResponse { order_id: number; product_id: number; product_name: string;
                                   unit_price: number; quantity: number; total: number }
```

`products` holds one line per order: a product ordered twice gives two lines, each with its own
`order_id`, `quantity` and line `total`. A customer without any order has an empty `products`
list and `total` of 0.

---

## Orders (`/api/v1/orders`)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/api/v1/orders` | Authenticated | Paginated `PageResponse<OrderResponse>` (flat list); standard `page`/`size`/`sort` params |
| GET | `/api/v1/orders/{id}` | Authenticated | Single `OrderResponse` with `customer` and `product` embedded |
| POST | `/api/v1/orders` | Authenticated | **Cart checkout** -- no request body; creates an order from the user's current cart; returns `OrderResponse` |
| PUT | `/api/v1/orders/{id}` | ADMIN | Body `OrderRequest`; returns updated `OrderResponse` |
| DELETE | `/api/v1/orders/{id}` | ADMIN | |
| PATCH | `/api/v1/orders/{id}/status` | ADMIN | Body `OrderStatusUpdateRequest`; returns updated `OrderResponse` |

**Models:**

```ts
interface OrderRequest            { customer_id: number; product_id: number; quantity: number }
interface OrderStatusUpdateRequest { status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' }
interface OrderResponse           { id: number; order_number: string; status: 'PENDING' | 'CONFIRMED' | 'CANCELLED';
                                    customer: OrderCustomerResponse; product: ProductResponse;
                                    quantity: number; total_amount: number;
                                    items: OrderItemResponse[] }
interface OrderCustomerResponse   { id: number; first_name: string; last_name: string; telephone: string;
                                    email: string; address: string }
interface OrderItemResponse       { id: number; product_id: number; product_name: string;
                                    unit_price: number; quantity: number; subtotal: number }
```

> **Creating an order** requires using the Cart API first:
> 1. `POST /api/v1/cart/items` to add product(s) to the cart.
> 2. `POST /api/v1/orders` (no body) to checkout and create the order.
> The `OrderFormDialog` must manage this two-step flow.

---

## Cart (`/api/v1/cart`) -- Authenticated

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/v1/cart` | -- | Returns the authenticated user's current cart |
| POST | `/api/v1/cart/items` | `CartItemRequest` | Adds an item; returns updated `CartResponse` |
| PATCH | `/api/v1/cart/items/{itemId}` | `CartItemUpdateRequest` | Updates quantity; returns updated `CartResponse` |
| DELETE | `/api/v1/cart/items/{itemId}` | -- | Removes one item; returns updated `CartResponse` |
| DELETE | `/api/v1/cart` | -- | Clears all items; returns updated `CartResponse` |

**Models:**

```ts
interface CartItemRequest      { product_id: number; quantity: number }
interface CartItemUpdateRequest { quantity: number }
interface CartItemResponse     { id: number; product_id: number; product_name: string;
                                  unit_price: number; quantity: number; subtotal: number }
interface CartResponse         { id: number; items: CartItemResponse[]; total: number }
```

---

## Business rules the UI must enforce

| Rule | Where |
|---|---|
| Registration creates a disabled account; user receives a 6-digit OTP by email | ActivateAccountPage: two fields (email + code) |
| A locked account cannot log in | Login form: show backend message from 401 |
| The 401 on login is the same for wrong email and wrong password (no user enumeration) | Show backend message as-is; no redirect |
| `logout` must call the backend even if the response fails, then clear the session | `authStore.logout()` |
| An admin cannot lock their own account | Disable the lock button on the current user's own row; backend also returns 422 |
| Deleting a role/permission still assigned returns 422 | Show backend message; keep the row |
| Role permissions and user roles are saved as a diff (`add` / `remove`) in one PATCH | Dialog with checkboxes; Save disabled while nothing changed |
| Deleting a category with products returns 422 | Show backend message; keep the row |
| Creating an order requires adding items to the cart first, then calling POST /orders | OrderFormDialog: cart + checkout two-step flow |
| `total_amount` of an order is computed by the server | Show a preview in the dialog; display the server's `total_amount` once the order is saved |
| A product PUT can return 409 (modified elsewhere) | Show message, keep dialog open, offer to reload |
| Passwords and tokens are never logged, displayed or stored beyond the JWT | All auth flows |

---

## Validation rules (mirror as form rules)

| Field | Rule |
|---|---|
| `email` | Required, valid email format |
| `username` | Required, 3-50 characters |
| `password`, `new_password` | Required, at least 1 character (backend enforces policy) |
| `confirm_password` | Required, must match `password` / `new_password` |
| `activation_code` | Required, exactly 6 digits |
| `role_name` | Required (not blank) |
| `resource`, `action` | Required (not blank) |
| `category_name`, `product_name`, `address` | Required (not blank) |
| `unit_price` | Required, greater than 0 |
| `category_id`, `customer_id`, `product_id` | Required |
| `telephone` | Required, matches `^\+?[0-9()\-\s]{7,20}$` |
| `quantity` | Required, integer, greater than 0 |
| `first_name`, `last_name` (user, customer) | Required (not blank) |
