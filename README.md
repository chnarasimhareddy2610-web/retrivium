# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Deploying to Vercel

The app is a single-page React + Vite build, so it deploys as static files. `vercel.json`
contains an SPA rewrite that sends unknown paths to `/index.html`, which is what lets
`/dashboard`, `/claims`, `/browse` and `/security` survive a direct visit or a browser
refresh. Hashed files under `/assets` are still served as normal static assets.

### Build settings

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | `npm ci` |
| Node.js version | 20.19+ or 22.12+ (pinned in `package.json` `engines`, required by Vite 8) |

Vercel usually detects Vite automatically; set the values above if it does not.

### Environment variables

Both variables are read at build time and must be configured in the Vercel project's
environment settings (Project → Settings → Environment Variables) for the Production and
Preview environments. Do not commit them; `.env.local` is for local development only.

| Variable name | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable (anon) key |

Values are never stored in this repository — copy them from your own Supabase project
settings and enter them directly in Vercel.

### Supabase Auth redirects

In the Supabase dashboard, open Authentication → URL Configuration and set:

- **Site URL**: the deployed origin, e.g. `https://<your-project>.vercel.app`.
- **Redirect URLs**: add that origin plus `/**` (and any preview or custom domain you use),
  so signup confirmation links return to the deployed app instead of localhost.

Supabase storage (`item-images`) and the database migrations need no Vercel-side
configuration; they live in the Supabase project.

---

# MERN backend (migration branch `mern-migration`)

The Supabase build above stays the stable, deployed fallback. On the
`mern-migration` branch a Node.js + Express + MongoDB API is being built in
`server/`, alongside the unchanged React frontend. Phase 1 is the transport
foundation only: configuration, security middleware, a health endpoint and
graceful shutdown. No authentication, no models, no business routes yet.

## Architecture

```
server/
  app.js                    Express app: helmet, CORS, JSON parsing, rate limit,
                            404 + central error handler (no sockets opened)
  server.js                 Entry point: connect MongoDB, listen, graceful shutdown
  config/env.js             dotenv + zod validation of required variables
  config/db.js              Reusable Mongoose connection, state helpers
  middleware/notFound.js    404 for unmatched routes
  middleware/errorHandler.js  Single JSON error response; hides internal errors
  routes/healthRoutes.js    GET /api/health
  controllers/healthController.js
  utils/ApiError.js         Operational HTTP error type
  utils/check.js            `npm run check` self-check
```

The frontend and backend are separate processes with separate dependency trees.
The frontend keeps reading `VITE_SUPABASE_*` from `.env.local`; the server reads
its own `server/.env`. Nothing in `src/` was changed for this migration.

## Server installation

```bash
cd server
npm install
```

The server has its own `package.json` and `package-lock.json`; the frontend
dependencies are untouched.

## Server environment setup

1. Copy the template: `cp server/.env.example server/.env` (PowerShell:
   `Copy-Item server/.env.example server/.env`).
2. Fill in the values. **You must supply your own MongoDB Atlas connection
   string** — create a cluster, a database user and add your IP to the Atlas
   access list, then paste the `mongodb+srv://…` URI into `MONGODB_URI` locally.
   It is never committed and never logged.
3. `server/.env` is git-ignored; `server/.env.example` is the tracked template
   and must keep placeholders only.

| Variable | Required | Notes |
| --- | --- | --- |
| `PORT` | no (default `5000`) | HTTP port |
| `NODE_ENV` | no (default `development`) | `development` \| `test` \| `production` |
| `CLIENT_ORIGIN` | no (default `http://localhost:5173`) | Exact origin allowed by CORS |
| `MONGODB_URI` | **yes** | MongoDB Atlas connection string |

Missing or malformed configuration fails at startup with a message naming the
variable, never echoing its value.

## Running both processes

```bash
# terminal 1 - frontend (from the repo root)
npm run dev            # http://localhost:5173

# terminal 2 - backend (from server/)
cd server
npm run dev            # http://localhost:5000, restarts on change (node --watch)
```

Other server scripts: `npm start` (no watch) and `npm run check` (validates
required files, parses every server file, confirms `.env.example` documents the
variables).

## Health endpoint

```
GET http://localhost:5000/api/health
```

```json
{
  "success": true,
  "status": "ok",
  "service": "retrivium-api",
  "environment": "development",
  "uptimeSeconds": 12,
  "timestamp": "2026-12-07T10:00:00.000Z",
  "database": { "status": "connected" }
}
```

Returns `200` when MongoDB is connected and `503` with `"status": "degraded"`
when it is not. It never returns the connection string, host, credentials or
internal error details. Unknown routes return a JSON `404`.

The server will not start without a working database connection, so this
endpoint is only reachable once `MONGODB_URI` is valid.

## Authentication API (phase 2)

The Express API now owns authentication: users, bcrypt password hashes, JWT
access tokens and rotating refresh sessions. **The React app still signs in
through Supabase** — the frontend cutover happens only after the item, claim and
storage services are migrated, because those modules depend on a Supabase
session.

Extra server variables (see `server/.env.example`):

| Variable | Required | Notes |
| --- | --- | --- |
| `JWT_ACCESS_SECRET` | **yes** | ≥ 32 random characters; signs both token types |
| `ACCESS_TOKEN_TTL` | no (default `15m`) | Access token lifetime |
| `REFRESH_TOKEN_TTL` | no (default `7d`) | Refresh session lifetime |
| `BCRYPT_ROUNDS` | no (default `12`) | bcrypt cost, 10–15 |
| `COOKIE_SAME_SITE` | no (default `lax`) | `lax` locally, `none` for a cross-origin HTTPS deployment |

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### Endpoints

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | — | Always creates a `student`; 10 req/15 min |
| POST | `/api/auth/login` | — | Sets the refresh cookie; 10 failures/15 min |
| POST | `/api/auth/refresh` | refresh cookie | Rotates the cookie, returns a new access token |
| POST | `/api/auth/logout` | refresh cookie | Revokes the session family, clears the cookie |
| GET | `/api/auth/me` | `Authorization: Bearer` | Returns the current user |
| GET | `/api/health` | — | Unchanged from phase 1 |

`POST /api/auth/register` body: `fullName`, `email`, `password` (8–72 chars),
optionally `studentId`, `department`, `year`, `phone`. Bodies are strict — a
`role` key is rejected with `400`, never honoured.

### Response contract (for the future frontend cutover)

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "…", "email": "…", "fullName": "…", "studentId": null,
      "department": null, "year": null, "phone": null, "avatarUrl": null,
      "role": "student", "createdAt": "…", "updatedAt": "…"
    },
    "accessToken": "<jwt>",
    "tokenType": "Bearer",
    "expiresIn": 900
  }
}
```

Errors are uniform: `{ "success": false, "error": { "message": "…", "code": "…", "details": [{ "field", "message" }] } }`
with codes `VALIDATION_ERROR`, `EMAIL_IN_USE`, `INVALID_CREDENTIALS`,
`NO_ACCESS_TOKEN`, `INVALID_ACCESS_TOKEN`, `NO_REFRESH_TOKEN`,
`INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_REUSED`, `INSUFFICIENT_ROLE`,
`ORIGIN_NOT_ALLOWED`, `RATE_LIMITED`.

Client rules for the cutover: keep the access token in memory only (never
`localStorage`), send `credentials: "include"` on auth calls, call
`/api/auth/refresh` once on 401 and retry, and treat `/api/auth/me` as the
session bootstrap instead of `supabase.auth.getSession()`.

### Tokens

- Access JWT: `HS256`, 15 minutes, `iss=retrivium-api`, `aud=retrivium-web`,
  claims `sub`, `role`, `type=access`.
- Refresh JWT: same signing secret, `type=refresh`, `jti` = session id, carried
  only in the `retrivium_refresh` cookie (`HttpOnly`, `SameSite` from config,
  `Secure` in production, `Path=/api/auth`, lifetime `REFRESH_TOKEN_TTL`).
- MongoDB stores only a SHA-256 hash of each refresh token, plus expiry, family
  id and revocation state (`RefreshSession`, TTL-indexed on `expiresAt`).
- Rotation: every refresh revokes the presented record and issues a successor in
  the same family. Presenting an already-rotated token revokes the whole family
  (replay defence). Logout revokes the family.

### Staff accounts

Public registration cannot create `security` or `admin` users. Provision them
locally with the CLI (password hashed with bcrypt, never echoed or logged):

```bash
cd server
npm run staff:create -- --email desk@university.edu --role security --name "Desk Officer"
# or interactively:
npm run staff:create
# or from the environment:
STAFF_EMAIL=… STAFF_PASSWORD=… STAFF_ROLE=admin STAFF_FULL_NAME="…" node scripts/createStaff.js
```

It validates the role (`security` | `admin`), refuses to touch an existing
account without `--update` (which resets password and role), and exits non-zero
with a clear message on any validation failure. `--help` lists every flag.

### Authorization

`requireAuth` verifies the access JWT (signature, expiry, issuer, audience) and
re-reads the user from MongoDB, so role changes and deleted accounts take effect
immediately. `requireRole("security", "admin")` then authorises from that
database record. A `userId` in the request body is never used as identity.
