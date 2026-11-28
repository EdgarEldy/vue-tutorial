# Produits

[English](../en/06-products.md) · [Sommaire](01-overview.md)

## Consulter et filtrer

Les pages publiques `/products` et `/products/:id` lisent `/products` et `/products/{id}`. La liste envoie au serveur pagination et filtres de nom, catégorie et prix ; la recherche par nom est temporisée de 300 ms et un changement de filtre revient à la première page. Les filtres numériques transmis doivent être positifs ; les valeurs absentes sont omises. Le service accepte également `sort`, mais les colonnes affichées ne sont pas triables.

Le détail affiche les informations du produit et ses images lorsqu'elles sont disponibles. Les réponses comprennent notamment prix, état actif, catégorie et métadonnées d'images ; aucune interface de téléversement d'image n'est promise ici.

## Administrer

Un `ADMIN` peut créer, modifier et supprimer. Le formulaire transmet `category_id`, `product_name`, `unit_price` et éventuellement `description` ; le prix doit être strictement positif. Un `PUT` peut échouer avec 409 en cas de modification concurrente : le dialogue présente l'erreur et propose un rechargement. Voir `src/features/products` et le [contrat](../../contracts/API_CONTRACT.md).
