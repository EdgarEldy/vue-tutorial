# Architecture

[English](../en/02-architecture.md) · [Sommaire](01-overview.md)

## Organisation réelle

- `src/main.ts` installe Pinia, Vuetify, Vue Router, les directives et Vue Query ; `App.vue` vérifie la session restaurée et affiche les notifications.
- `src/router` assemble les routes des fonctionnalités et applique les guards ; `components/layout/Shell.vue` contient navigation et dashboard.
- `src/features/<domaine>` regroupe les vues, dialogues, services, types et composables du domaine. Les routes RBAC sont regroupées dans `features/rbac`, les autres opérations dans `users`, `roles` et `permissions`.
- `src/plugins` configure Axios, Vue Query et Vuetify ; `stores/auth.ts` gère la session ; `composables`, `directives`, `components/ui`, `types` et `utils` contiennent les éléments partagés.

## Suivre une requête

Une vue appelle un composable Vue Query, qui appelle un service Axios. Le service extrait `data` de l'enveloppe `ApiResponse<T>` ; une liste renvoie notamment `content`, `page`, `size`, `totalElements` et `totalPages`. Les mutations actualisent ou invalident les requêtes pertinentes. Les données serveur sont dans Vue Query, pas dans le store de session Pinia.

`api` ajoute le bearer token aux requêtes protégées ; `publicApi` ne l'ajoute pas. La configuration par défaut est `/api/v1`. Les requêtes Vue Query ont un `staleTime` de 30 secondes, un nouvel essai et pas de rechargement au focus ; les mutations ne sont pas réessayées automatiquement.

Les données sensibles de clients, commandes et panier sont associées au `jti` de session et leur cache est retiré lors d'un changement de session. Voir [auth](04-core-and-auth.md) et [commandes](08-orders.md).
