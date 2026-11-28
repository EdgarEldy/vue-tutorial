# Categories

[Français](../fr/05-categories.md) · [Contents](01-overview.md)

## Workflow

`/categories` shows a paginated list and `/categories/:id` shows a detail with its products. Reads are public, through `publicApi`: the list calls `GET /categories`, the detail `GET /categories/{id}`. The contract specifies that products are populated only in the detail.

An administrator can create or edit a category by its `category_name`, then confirm deletion. `POST`, `PUT` and `DELETE` use the authenticated client. The server may reject deletion of a category containing products with 422; the UI must retain the row and explain the refusal.

## Explore

Follow `src/features/categories/service.ts`, `composables/` and `dialogs/CategoryFormDialog.vue` to see the service, query and mutation. See [products](06-products.md) for category associations and the [contract](../../contracts/API_CONTRACT.md) for complete models.
