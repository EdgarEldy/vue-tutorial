# Project decisions

## Profile edit authorization

- Context: The README described profile editing as available to any authenticated user, while `contracts/API_CONTRACT.md` marks the `/users` endpoints, including `PUT /users/{id}`, as ADMIN-only.
- Choice: Treat the API contract as authoritative. All authenticated users may view their profile, but only administrators see the profile edit action.
- Reason: The client must not offer a mutation the documented server contract will reject; changing the endpoint authorization requires a backend contract update.
