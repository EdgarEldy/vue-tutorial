# Vue d'ensemble

[English](../en/01-overview.md)

Ce tutoriel présente une application Vue 3/TypeScript de gestion d'un catalogue, de clients et de commandes, consommant une API REST. Le [README](../../README.md) expose les objectifs et le [contrat API](../../contracts/API_CONTRACT.md) décrit les échanges ; les guides ci-dessous distinguent l'interface effectivement réalisée des intentions du tutoriel.

## Parcours conseillé

1. [Mise en place](00-setup.md) : outils, proxy et commandes.
2. [Architecture](02-architecture.md) et [conventions](03-conventions.md) : organisation et flux.
3. [Socle, authentification et RBAC](04-core-and-auth.md) : session et accès.
4. [Catégories](05-categories.md), [produits](06-products.md), [clients](07-customers.md) et [commandes et panier](08-orders.md) : parcours et contrat.
5. [Dashboard](09-dashboard.md) : données de démonstration et limites.

Les catégories et produits sont consultables sans connexion ; les clients et commandes nécessitent une session. Les actions d'administration sont réservées au rôle `ADMIN` dans l'interface. Les contrôles client ne remplacent jamais l'autorisation du serveur.
