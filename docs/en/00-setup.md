# Setup

[Français](../fr/00-setup.md) · [Contents](01-overview.md)

## Prerequisites

Install Git, Yarn 1 (the repository has a classic `yarn.lock`) and a recent Node.js release. Node 24 meets the current dependency requirements; Vite and Vitest have different minimum versions, so check their `engines` fields if using another version. Real operations require an API compatible with the [contract](../../contracts/API_CONTRACT.md).

## Install and run

From the repository root:

```powershell
yarn install --frozen-lockfile
yarn dev
```

Open the address printed by Vite, usually `http://localhost:5173`. In development, the Vite proxy forwards `/api/v1` to `http://localhost:8080` by default. Start a compatible API separately at that address. To use another base, set `VITE_API_BASE_URL` before starting Vite; this override may require API-side CORS configuration. The Vite proxy does not configure a production server.

## Validate

```powershell
yarn lint
yarn test
yarn build
yarn preview
```

`build` also runs `vue-tsc`; `preview` serves the local build and is not a deployment. Vitest tests use jsdom; a real API is still needed to try network flows. See the [README](../../README.md) and [conventions](03-conventions.md).
