# Overview

[Français](../fr/01-overview.md)

This tutorial describes a Vue 3/TypeScript application for managing a catalog, customers and orders through a REST API. The [README](../../README.md) gives the objectives and the [API contract](../../contracts/API_CONTRACT.md) describes exchanges; these guides distinguish the implemented interface from tutorial intentions.

## Suggested reading

1. [Setup](00-setup.md): tools, proxy and commands.
2. [Architecture](02-architecture.md) and [conventions](03-conventions.md): organization and flow.
3. [Core, authentication and RBAC](04-core-and-auth.md): sessions and access.
4. [Categories](05-categories.md), [products](06-products.md), [customers](07-customers.md) and [orders and cart](08-orders.md): workflows and contract.
5. [Dashboard](09-dashboard.md): demo data and limitations.

Categories and products can be read without signing in; customers and orders require a session. Administrative actions are restricted to `ADMIN` in the UI. Client checks never replace server authorization.
