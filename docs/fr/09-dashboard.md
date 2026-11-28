# Dashboard

[English](../en/09-dashboard.md) · [Sommaire](01-overview.md)

À `/`, `src/components/layout/Shell.vue` affiche le tableau de bord dans le shell authentifié. Les cartes de revenu, commandes, clients et produits ainsi que les commandes récentes proviennent de tableaux statiques de démonstration dans le composant, **pas** de requêtes API. Les statuts affichés dans cette maquette ne décrivent pas les statuts du contrat des commandes.

La navigation latérale mène aux fonctionnalités réelles ; sa section administration dépend du rôle `ADMIN`. Le shell propose un tiroir adapté au mobile, un changement de thème, le profil et la déconnexion. L'icône de notification est visuelle : aucune fonctionnalité de notifications n'est implémentée ici. Ne prenez pas les chiffres du dashboard pour des données métier.
