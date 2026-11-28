# Products

[Français](../fr/06-products.md) · [Contents](01-overview.md)

## Browse and filter

The public `/products` and `/products/:id` pages read `/products` and `/products/{id}`. The list sends pagination and name, category and price filters to the server; name search is debounced by 300 ms and a filter change returns to the first page. Numeric filters sent must be positive; absent values are omitted. The service also accepts `sort`, but the displayed columns are not sortable.

The detail displays product information and images when available. Responses include price, active state, category and image metadata; no image-upload interface is promised here.

## Administer

An `ADMIN` can create, edit and delete. The form sends `category_id`, `product_name`, `unit_price` and optionally `description`; price must be strictly positive. A `PUT` can return 409 after a concurrent modification: the dialog shows the error and offers a reload. See `src/features/products` and the [contract](../../contracts/API_CONTRACT.md).
