# Dashboard

[Français](../fr/09-dashboard.md) · [Contents](01-overview.md)

At `/`, `src/components/layout/Shell.vue` renders the dashboard in the authenticated shell. Revenue, order, customer and product cards and recent orders come from static demo arrays in the component, **not** API requests. The statuses shown in this mockup are not the order contract's statuses.

The sidebar links to real features; its administration section depends on the `ADMIN` role. The shell offers a mobile-aware drawer, theme switching, profile and logout. The notification icon is visual: no notification feature is implemented here. Do not treat dashboard figures as business data.
