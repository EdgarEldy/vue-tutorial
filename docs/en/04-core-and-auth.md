# Core, authentication and RBAC

[Français](../fr/04-core-and-auth.md) · [Contents](01-overview.md)

## Sign in

Public routes are `/login`, `/register`, `/activate-account`, `/forgot-password` and `/reset-password`. Registration creates an account activated with a six-digit code; password reset sends the token as a query parameter. `/profile` loads `/auth/me` and allows supported fields to be edited through `/users/{id}`.

After login, the Pinia store decodes the access JWT (`sub`, `roles`, `permissions`, `exp`, `jti`) and rejects malformed or expired tokens. “Remember me” selects `localStorage`; otherwise the session uses `sessionStorage`. On startup, a restored session is verified through `/auth/me`; failure can require signing in again. Expiry clears the session; logout starts `/auth/logout` and immediately clears local state even if the request fails. This flow does not automatically refresh tokens.

Client decoding does not verify the signature. Never treat these checks as a security boundary; the server must validate and authorize every request.

## Authorization

Protected routes redirect to `/login?returnUrl=...`. User, role and permission routes require `ADMIN`; guard denial leads to the not-found page. `useHasRole`, `useHasPermission`, `v-role` and `v-permission` expose reactive claims to the interface. A directive hides an element; it does not secure the API.

Administration offers users (edit, lock/unlock, delete, manage roles), roles (create, edit, delete, manage permissions) and permissions (create, delete). Assignments send one PATCH containing `add` and `remove` differences. Business-rule failures, including assignments still in use, are displayed rather than assumed successful. See the [contract](../../contracts/API_CONTRACT.md).
