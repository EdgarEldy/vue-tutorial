# Mise en place

[English](../en/00-setup.md) · [Sommaire](01-overview.md)

## Prérequis

Installez Git, Yarn 1 (le dépôt contient un `yarn.lock` classique) et une version récente de Node.js. Node 24 convient aux dépendances actuelles ; Vite et Vitest imposent des versions minimales différentes, aussi consultez leurs champs `engines` si vous utilisez une autre version. Il faut une API compatible avec le [contrat](../../contracts/API_CONTRACT.md) pour les opérations réelles.

## Installer et lancer

À la racine du dépôt :

```powershell
yarn install --frozen-lockfile
yarn dev
```

Ouvrez l'adresse indiquée par Vite, généralement `http://localhost:5173`. Par défaut, les appels `/api/v1` sont transmis en développement à `http://localhost:8080` par le proxy Vite. Démarrez séparément une API compatible à cette adresse. Pour utiliser une autre base, définissez `VITE_API_BASE_URL` avant de lancer Vite ; ce remplacement peut nécessiter une configuration CORS côté API. Le proxy Vite ne configure pas le serveur de production.

## Vérifier

```powershell
yarn lint
yarn test
yarn build
yarn preview
```

`build` exécute aussi `vue-tsc` ; `preview` sert le build local et ne remplace pas un déploiement. Les tests Vitest utilisent jsdom ; une API réelle reste nécessaire pour essayer les parcours réseau. Consultez le [README](../../README.md) et les [conventions](03-conventions.md).
