# Fardad GIS integration

The existing Leaflet UI uses the existing `fardadniroo_back` API. No separate accounts or database. No new dependencies.

## Setup

1. Back up the backend database before applying schema changes.
2. From the backend environment, review `python manage.py migrate --plan`, then apply `python manage.py migrate` when approved. New migrations: accounts 0003; core 0004–0006. These were tested on an isolated SQLite database, not applied to the working database. SQLite rebuilds the user/station tables to add defaulted columns; review against your deployment DB.
3. Enable **دسترسی به نقشه** on the user in Fardad user management or Django Admin. Defaults to false, including existing administrators. Regular accounts cannot set their own flag.
4. Copy `.env.example` to a local environment file. Set `BACKEND_PROXY_URL` for development (default http://127.0.0.1:8000), `VITE_FARDAD_URL` to the Fardad frontend origin. `VITE_BACK_END_URL` may be blank with a same-origin API proxy. Production serving needs `/api` forwarded to Django or an explicit HTTPS backend origin with allowed CORS.
5. Log into GIS using the existing phone/password. Each frontend maintains its own login; no token is sent through URLs. Select an existing owned project.

## Use

- Create **عمومی** layers for ordinary drawings/imported Excel geometry.
- Create **ایستگاه** layers, choose a station from the selected project, then draw its marker or polygon. One feature per station. Hover shows current summary; click/tap loads details. Station data stays in Fardad.
- Layers/features persist server-side. Refresh reloads summaries. Visibility is a local display preference, not shared state.
- Removing a layer/feature never removes its station. Station deletion is blocked while referenced. User/project ownership checks apply even to admins using the map.
- Excel imports remain general layers and are atomic, maximum 500 features per file. Automatic Excel-to-station matching is not implemented. Each geometry is capped at 10,000 coordinates and 500 KB. No spatial search/PostGIS.
- Newly submitted stations retain all circuit codes. Older stations can show only circuit codes recoverable from their line-trap/lightning-arrester records; missing historical codes cannot be reconstructed.

## Checks

`node map-integration.test.cjs`, `npm run build`, `npm run lint`.
Backend: `python manage.py test accounts core substation` with an explicitly isolated test database. Do not run against production database settings.
