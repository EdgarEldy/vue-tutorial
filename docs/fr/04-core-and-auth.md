# Socle, authentification et RBAC

[English](../en/04-core-and-auth.md) · [Sommaire](01-overview.md)

## Se connecter

Les routes publiques sont `/login`, `/register`, `/activate-account`, `/forgot-password` et `/reset-password`. L'inscription crée un compte à activer avec un code à six chiffres ; la réinitialisation transmet le token en paramètre de requête. Le profil `/profile` charge `/auth/me` et permet la modification des champs pris en charge via `/users/{id}`.

Après connexion, le store Pinia décode le JWT d'accès (`sub`, `roles`, `permissions`, `exp`, `jti`) et rejette un token mal formé ou expiré. « Remember me » choisit `localStorage` ; sinon la session utilise `sessionStorage`. Au démarrage, une session restaurée est vérifiée avec `/auth/me` ; un échec peut imposer une nouvelle connexion. L'expiration efface la session ; la déconnexion lance `/auth/logout` et efface immédiatement l'état local, même en cas d'échec réseau. Il n'y a pas de renouvellement automatique du token dans ce parcours.

Le décodage client ne vérifie pas la signature. Ne considérez jamais ces contrôles comme une frontière de sécurité ; le serveur doit valider et autoriser chaque requête.

## Autorisation

Les routes protégées redirigent vers `/login?returnUrl=...`. Les routes utilisateurs, rôles et permissions exigent `ADMIN` ; un accès refusé par un guard mène à la page introuvable. `useHasRole`, `useHasPermission`, `v-role` et `v-permission` exposent les claims réactifs pour l'interface. Une directive masque un élément, elle ne sécurise pas l'API.

L'administration propose utilisateurs (modifier, verrouiller/déverrouiller, supprimer, gérer les rôles), rôles (créer, modifier, supprimer, gérer les permissions) et permissions (créer, supprimer). Les associations envoient un seul PATCH contenant les différences `add` et `remove`. Les refus métier, notamment une affectation encore utilisée, sont affichés sans supposer la réussite. Voir le [contrat](../../contracts/API_CONTRACT.md).
