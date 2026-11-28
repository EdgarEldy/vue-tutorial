# Orders and cart

[Français](../fr/08-orders.md) · [Contents](01-overview.md)

## List and detail

`/orders` and `/orders/:id` require a session. `GET /orders` returns a flat paginated list; the service sends `page`, `size` and optionally `sort`. In the view, searching by number or customer name and filtering by status apply **only to rows on the loaded page**, not to every server order. The count and pagination remain based on server `totalElements`: an empty filtered page does not mean there are no matches elsewhere.

Contract statuses are `PENDING`, `CONFIRMED` and `CANCELLED`. The detail displays `items`, their subtotals and the server-provided `total_amount`. Although the contract presents customer and product as objects, the code handles `customer` and `product` sometimes observed as `null`: an unavailable customer is indicated, and editing requires missing references to be selected. Do not recalculate the saved total from an estimate.

## Create from the cart

The contract allows an authenticated user to use the cart and check out; in this interface the create button and dialog are restricted to `ADMIN`.

1. Open “New Order”: the existing cart is loaded, not automatically cleared.
2. Choose a product and a positive integer quantity to call `POST /cart/items`. Multiple lines can be added; a line can be removed or the cart explicitly cleared.
3. With a nonempty cart, confirm: `POST /orders` is sent **without a body**. The result displays the server-returned `total_amount`.

The service also exposes `PATCH /cart/items/{itemId}` to change a quantity, but the current dialog has no such control. Editing an existing order is separate from the cart: `PUT /orders/{id}` sends `customer_id`, `product_id`, `quantity`. An administrator can also change status or delete after confirmation. Errors and conflicts remain subject to server handling. See the [contract](../../contracts/API_CONTRACT.md).
