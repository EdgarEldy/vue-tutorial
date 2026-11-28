# Clients

[English](../en/07-customers.md) · [Sommaire](01-overview.md)

## Parcours

Une session est nécessaire pour `/customers`, `/customers/:id` et `/customers/:id/orders`. La liste appelle `GET /customers` avec pagination et recherche facultative par nom. Le détail affiche coordonnées, lignes de produits commandés et `total` calculé par le serveur ; l'historique utilise `GET /customers/{id}/orders`, paginé.

Le contrat décrit une ligne par commande dans `products` : un même produit commandé deux fois peut apparaître deux fois. Sans commande, la liste est vide et le total vaut zéro. Les écrans présentent chargement, erreur et absence de données sans inventer des résultats.

## Modification

Seul `ADMIN` dispose des actions créer, modifier et supprimer dans l'interface. Le formulaire envoie `first_name`, `last_name`, `telephone`, `email` et `address` ; vérifiez notamment le format du téléphone et l'unicité de l'email côté serveur. Les services utilisent le client authentifié et les données de requête sont isolées par session. Voir le [contrat](../../contracts/API_CONTRACT.md) et les [commandes](08-orders.md).
