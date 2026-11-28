# Conventions

[English](../en/03-conventions.md) · [Sommaire](01-overview.md)

## Lire et étendre une fonctionnalité

Les composants emploient généralement Vue 3 avec `<script setup lang="ts">`, des vues et dialogues Vuetify et des composables `use...`. Les imports `@/` pointent vers `src`. Gardez les appels HTTP dans les services et l'état serveur dans Vue Query ; centralisez les types de requête et réponse dans le domaine. Les composants partagés incluent `LoadingSpinner`, `ErrorBanner`, `EmptyState` et `ConfirmDialog`.

Les corps et modèles respectent les noms `snake_case` du contrat, par exemple `product_name` ; les paramètres de filtrage produits utilisent `categoryId`, `productName`, `minPrice` et `maxPrice`. Ne confondez pas la page API indexée à zéro avec la page affichée par Vuetify indexée à un.

## Validation et erreurs

Les formulaires combinent règles Vuetify et schémas Zod. Reproduisez les contraintes du [contrat](../../contracts/API_CONTRACT.md), sans supposer que la validation du navigateur suffit. `mapApiError` normalise les erreurs en `AppError` : validation, non-authentifié, interdit, introuvable, conflit, règle métier, serveur et réseau. Un 401 de login reste une erreur de formulaire ; les autres 401 peuvent effacer la session et rediriger. Un 403 produit une notification « Access denied ». Les erreurs de champs peuvent être affichées à côté des champs.

Avant de proposer une modification, utilisez les commandes de [validation](00-setup.md) et testez les états de chargement, erreur, vide, permissions et succès concernés.
