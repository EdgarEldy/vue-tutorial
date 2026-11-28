# Catégories

[English](../en/05-categories.md) · [Sommaire](01-overview.md)

## Parcours

`/categories` présente une liste paginée et `/categories/:id` un détail avec ses produits. La lecture est publique, via `publicApi` : la liste appelle `GET /categories`, le détail `GET /categories/{id}`. Le contrat précise que les produits ne sont renseignés que dans le détail.

Un administrateur peut créer ou modifier une catégorie par son `category_name`, puis confirmer sa suppression. Les écritures `POST`, `PUT` et `DELETE` utilisent le client authentifié. Le serveur peut refuser la suppression d'une catégorie contenant des produits avec 422 ; l'interface doit conserver la ligne et expliquer le refus.

## À explorer

Suivez `src/features/categories/service.ts`, `composables/` et `dialogs/CategoryFormDialog.vue` pour observer service, requête et mutation. Consultez les [produits](06-products.md) pour l'association à une catégorie et le [contrat](../../contracts/API_CONTRACT.md) pour les modèles complets.
