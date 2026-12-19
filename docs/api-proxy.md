# API prefix and proxy contract

The browser sends every API request to the same origin under `/api/...`. The
web server in front of the app strips the `/api` prefix and forwards the rest of
the path, with its query string, to the service that owns it. The services keep
their own paths and know nothing about the prefix.

Because API paths always start with `/api/`, page routes such as `/novels/...`,
`/library`, and `/admin/...` never collide with API endpoints, and reloading a
page always returns the app.

## Path mapping

| Browser path | Upstream service | Upstream path |
| --- | --- | --- |
| `/api/oauth2/...` | auth (`auth-api:8080`) | `/oauth2/...` |
| `/api/public/...` | auth | `/public/...` |
| `/api/user/...` | auth | `/user/...` |
| `/api/admin/...` | auth | `/admin/...` |
| `/api/novels...` | novels (`novels-api:8000`) | `/novels...` |
| `/api/genres` | novels | `/genres` |
| `/api/library...` | novels | `/library...` |
| `/api/moderation...` | novels | `/moderation...` |
| `/api/manuscripts...` | novels | `/manuscripts...` |
| `/api/covers/...` | novels | `/covers/...` |

A path matches when the first segment after `/api/` is exactly one of the names
above (`/api/novels` and `/api/novels/1` match, `/api/novelsx` does not). No
unprefixed API path is proxied. Any other path is served by the app, which
falls back to `index.html` so the router can render the page or its 404 page.

The production Nginx configuration in the infrastructure repository routes the
same novels paths, including `genres`, `moderation`, and `covers`
(albedo-infrastructure#28). If the genre list cannot be loaded, the catalog
hides its genre filter and keeps working.

`/api/covers/{novelId}/{sha256}.{ext}` is loaded by plain `<img>` tags, without
a bearer token: novel responses carry `coverImageUrl` as a path relative to the
novels service (`/covers/...`), and the app prefixes it with the novels API
base. Cover uploads
(`PUT /api/manuscripts/{id}/cover`) send up to 2 MiB, which is above the Nginx
default request body limit of 1 MiB; the novels location needs
`client_max_body_size 3m`.

The auth service endpoints the frontend calls today are `/oauth2/token`,
`/oauth2/revoke`, `/user/logout`, `/user/me`, `/user/me/password`,
`/user/role-requests`, `/user/role-requests/me`,
`/admin/promotions...`, `/admin/users...`, and `/public/user/register`.

## Development server

`vue.config.js` builds the proxy from `api-proxy.config.js`, which holds the
path lists above. Targets come from `VUE_AUTH_PROXY_TARGET` (default
`http://localhost:8080`) and `VUE_NOVELS_PROXY_TARGET` (default
`http://localhost:8000`). `src/config/apiProxy.test.ts` checks the mapping.

The proxy configuration is read when the dev server starts. Restart
`npm run serve` (or the Compose `frontend` container) after switching to a
branch that changes it.

## Direct service URLs

`authApiUrl` / `novelsApiUrl` in `window.__ALBEDO_CONFIG__`, or
`VUE_AUTH_API_URL` / `VUE_NOVELS_API_URL` at build time, replace the `/api`
prefix with a full service URL. The client then calls the service paths
directly (for example `https://auth.example.test/oauth2/token`). Leave them
empty to use the same-origin `/api` prefix.

## Production Nginx

The production image's Nginx configuration
(`docker/nginx/default.conf` in `albedo-infrastructure`) must follow the same
contract. Replace the unprefixed API locations with these, keeping the existing
`/healthz` location and SPA fallback:

```nginx
location ~ ^/api/(oauth2|public|user|admin)(/|$) {
    rewrite ^/api/(.*)$ /$1 break;
    proxy_pass http://auth-api:8080;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location ~ ^/api/(novels|genres|library|manuscripts|moderation|covers)(/|$) {
    client_max_body_size 3m;
    rewrite ^/api/(.*)$ /$1 break;
    proxy_pass http://novels-api:8000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

# Unknown API paths are errors, not app pages.
location /api/ {
    return 404;
}

location / {
    try_files $uri $uri/ /index.html;
}
```

Notes for that change:

- `rewrite ... break` strips the prefix and keeps the query string; `proxy_pass`
  inside a regex location must not carry a URI part.
- Remove the old `^/(oauth2|public|user|admin)` and
  `^/(novels|library|manuscripts)` locations. Otherwise reloading `/library`,
  `/novels/<id>`, or `/admin/requests` returns API responses instead of the app.
- Deploy it together with the frontend release that includes the `/api`
  prefix, not before it: older frontends call the unprefixed paths this change
  removes, and this frontend needs the `/api` locations.
