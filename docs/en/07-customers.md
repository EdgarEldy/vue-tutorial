# Customers

[Français](../fr/07-customers.md) · [Contents](01-overview.md)

## Workflow

A session is required for `/customers`, `/customers/:id` and `/customers/:id/orders`. The list calls `GET /customers` with pagination and optional name search. The detail displays contact information, ordered-product lines and the server-computed `total`; the history uses paginated `GET /customers/{id}/orders`.

The contract describes one line per order in `products`: a product ordered twice can appear twice. With no orders, the list is empty and the total is zero. Screens show loading, error and empty states without inventing results.

## Changes

Only `ADMIN` has create, edit and delete actions in the interface. The form sends `first_name`, `last_name`, `telephone`, `email` and `address`; in particular, check the phone format and server-side email uniqueness. Services use the authenticated client and query data is isolated by session. See the [contract](../../contracts/API_CONTRACT.md) and [orders](08-orders.md).
