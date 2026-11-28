# Commandes et panier

[English](../en/08-orders.md) · [Sommaire](01-overview.md)

## Liste et détail

`/orders` et `/orders/:id` exigent une session. `GET /orders` renvoie une liste plate paginée ; le service transmet `page`, `size` et éventuellement `sort`. Dans la vue, recherche par numéro ou nom de client et filtre par statut s'appliquent **uniquement aux lignes de la page chargée**, pas à toutes les commandes du serveur. Le compteur et la pagination restent basés sur `totalElements` serveur : une page filtrée vide ne signifie pas qu'aucune commande ne correspond ailleurs.

Les statuts du contrat sont `PENDING`, `CONFIRMED` et `CANCELLED`. Le détail montre les lignes `items`, leurs sous-totaux et `total_amount` fourni par le serveur. Bien que le contrat présente client et produit comme objets, le code traite les `customer` et `product` parfois observés à `null` : le client indisponible est signalé, et une modification exige de choisir les références manquantes. Ne recalculez pas le total enregistré à partir d'une estimation.

## Créer depuis le panier

Le contrat autorise un utilisateur authentifié à utiliser le panier et à effectuer le checkout ; dans cette interface, le bouton de création et son dialogue sont réservés à `ADMIN`.

1. Ouvrir « New Order » : le panier existant est chargé, sans être vidé automatiquement.
2. Choisir un produit et une quantité entière positive pour appeler `POST /cart/items`. Plusieurs lignes peuvent être ajoutées ; on peut retirer une ligne ou vider le panier explicitement.
3. Avec un panier non vide, confirmer : `POST /orders` est envoyé **sans corps**. Le résultat affiche le `total_amount` retourné par le serveur.

Le service expose aussi `PATCH /cart/items/{itemId}` pour modifier une quantité, mais le dialogue actuel n'offre pas ce contrôle. L'édition d'une commande existante est distincte du panier : `PUT /orders/{id}` transmet `customer_id`, `product_id`, `quantity`. L'administrateur peut également changer le statut ou supprimer après confirmation. Les erreurs et conflits restent à résoudre avec le serveur. Voir le [contrat](../../contracts/API_CONTRACT.md).
