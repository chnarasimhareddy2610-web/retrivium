# Retrivium — API Handoff (Express + MongoDB backend)

Backend contract for the React/Vite frontend. Every fact below was read from the
code in `server/` (branch `mern-migration`).

- API base URL, development: `http://localhost:5000`
- API base URL, production: the deployed API origin, for example `https://retrivium-api.example.com`
- All API paths start with `/api`.

## 1. Environment variables

Frontend (`.env.local`, placeholders only):

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Origin of the Express API. Development falls back to `http://localhost:5000`. Production builds must set it. |

Backend (`server/.env`, never committed):

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development` \| `test` \| `production` |
| `PORT` | HTTP port (default `5000`) |
| `CLIENT_ORIGIN` | The one origin allowed by CORS (default `http://localhost:5173`) |
| `MONGODB_URI` | MongoDB connection string for the application database |
| `TEST_MONGODB_URI` | Separate database whose name is exactly `retrivium_test`. Required by `npm test` only |
| `JWT_ACCESS_SECRET` | Signing secret, at least 32 characters |
| `ACCESS_TOKEN_TTL` | Access token lifetime, default `15m` |
| `REFRESH_TOKEN_TTL` | Refresh session lifetime, default `7d` |
| `BCRYPT_ROUNDS` | Password hash cost, 10-15 |
| `COOKIE_SAME_SITE` | `lax` (default), `strict`, or `none` for a cross-site deployment (HTTPS only) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Server-only image credentials |
| `CLOUDINARY_UPLOAD_PRESET` | Optional preset name included in the signature |

No secret is ever sent to the browser. The Cloudinary API secret stays on the
server; only the signature, the public API key, the cloud name and the exact
signed values are returned.

## 2. Response envelope and errors

Success:

```json
{ "success": true, "data": { } }
```

Failure:

```json
{
  "success": false,
  "error": {
    "message": "Human readable text.",
    "code": "MACHINE_CODE",
    "details": [{ "field": "name", "message": "…" }]
  }
}
```

`code` and `details` are optional. `details` is present for `VALIDATION_ERROR`
and for most 4xx responses that name a field. Unexpected server errors return
`500` with `"Internal server error."`; no stack trace or secret is ever in a
response body.

Error codes used by the API:

`VALIDATION_ERROR`, `INVALID_IDENTIFIER`, `INVALID_VALUE`, `INVALID_COORDINATES`,
`INVALID_IMAGE_PUBLIC_ID`, `DUPLICATE_KEY`, `REFERENCE_TAG_CONFLICT`,
`EMAIL_IN_USE`, `INVALID_CREDENTIALS`, `NO_ACCESS_TOKEN`,
`INVALID_ACCESS_TOKEN`, `INSUFFICIENT_ROLE`, `ORIGIN_NOT_ALLOWED`,
`NO_REFRESH_TOKEN`, `INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_REUSED`,
`RATE_LIMITED`, `IMAGE_UPLOAD_UNAVAILABLE`, `IMAGE_DELETE_FAILED`.

A malformed MongoDB id in a path or filter returns `400 INVALID_IDENTIFIER`
(never a 500). Unknown body fields return `400 VALIDATION_ERROR`; every body
schema is strict.

## 3. Authentication and token handling

- Access token: short-lived JWT, returned in the JSON body, held **in memory only** by the SPA. Send it as `Authorization: Bearer <token>`.
- Refresh token: `HttpOnly` cookie named `retrivium_refresh`, path `/api/auth`, `Secure` in production. All requests must use `credentials: "include"`.
- Rotation: `POST /api/auth/refresh` revokes the presented session and returns a new access token plus a new cookie. Replaying a used refresh token revokes the whole family and returns `401 REFRESH_TOKEN_REUSED`.
- The API re-reads the user on every request, so a deleted account or a changed role takes effect immediately.
- Rate limits: 10 registrations and 10 failed logins per 15 minutes, 60 refreshes per 15 minutes, 300 API requests per 15 minutes per IP (`/api/health` is exempt).
- State-changing routes also check the `Origin` header against `CLIENT_ORIGIN` (`403 ORIGIN_NOT_ALLOWED`).

### Auth endpoints

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | `{ fullName, email, password, studentId?, department?, year?, phone? }` | `201 { data: { user, accessToken, tokenType, expiresIn } }` |
| POST | `/api/auth/login` | `{ email, password }` | `200`, same shape |
| POST | `/api/auth/refresh` | none (cookie) | `200`, same shape |
| POST | `/api/auth/logout` | none (cookie) | `200 { data: { message: "Signed out." } }` |
| GET | `/api/auth/me` | none | `200 { data: { user } }` |

`user` = `{ id, email, fullName, studentId, department, year, phone, avatarUrl, role, createdAt, updatedAt }`.
Public registration always creates a `student`. A `role` in the body is rejected
with `400 VALIDATION_ERROR`.

## 4. Roles

| Role | Can do |
| --- | --- |
| `student` | Browse items, create/update own items, claim found items, read own claims and notifications |
| `security` | Everything a student can do, plus the campus-wide item and claim lists, claim approve/reject, handover |
| `admin` | Same as `security` |

Rules enforced in the service layer (not only in the UI):

- Item update: owner only, or `security`/`admin`. Students cannot change `status` or `recoveryState` (`403`).
- Claim: cannot claim your own report; found items only; one active claim per item per user.
- Approve/reject: `security`/`admin` only, and never your own claim.
- Handover: `security`/`admin` only, only with an approved claim, and the receiver must be that claimant.
- Review is one transaction: the claim decision, the item custody stage and the claimant notification are written together, and the status change is conditional. Two reviewers (or a double click) produce one decision and one notification; the other request gets `400` or `409`.
- Approval requires a `found` item that was not handed over. No review can move a resolved or handed-over item back to an earlier stage.
- A rejected claim can be filed again: the partial unique index covers only `pending`, `under_review` and `approved` claims.
- Rejecting one claim leaves the item at `claim_approved` when another claim on the same item is still approved. Rejecting the only active claim sets the item to `at_security`. The decision, the item stage and the notification are one transaction. Rejecting writes `rejectionReason` and sets `reviewedBy` and `reviewedAt`.
- Evidence is capped at 4000 characters after the four fields are combined, and rejection feedback at 1000.
- Model indexes are created at startup, because Mongoose auto-indexing is off in production. Duplicate emails, reference tags, active claims, handover records and refresh-token hashes depend on them.
- The five required unique indexes (User email, RefreshSession tokenHash, Item referenceTag, the partial active-claim index, HandoverRecord itemId) are built and then read back from MongoDB. If one is missing or not unique, startup logs the problem, closes the connection and exits with code 1 before the HTTP server listens. Failures of other indexes are logged and the API keeps running.

## 5. Endpoints

### Health

`GET /api/health` → `200` when MongoDB is connected, `503` otherwise:

```json
{ "success": true, "status": "ok", "service": "retrivium-api", "environment": "production",
  "uptimeSeconds": 42, "timestamp": "…", "database": { "status": "connected" } }
```

### Items

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/items` | Auth required. Query: `status`, `category`, `zone`, `search`, `mine=true`, `page` (default 1), `limit` (default 50, max 100) |
| GET | `/api/items/:id` | Auth required. `400 INVALID_IDENTIFIER`, `404` when missing |
| POST | `/api/items` | Auth + origin check. Body below |
| PATCH | `/api/items/:id` | Auth + origin check. Owner or staff |

`GET /api/items` response:

```json
{ "success": true,
  "data": { "items": [ { item } ], "pagination": { "page": 1, "limit": 50, "total": 12, "hasMore": false } } }
```

`search` is a literal fragment (regular-expression metacharacters are escaped,
maximum 120 characters). It matches `name`, `description` and `location`.
`mine=true` narrows the list to the token user.

`POST /api/items` body:

```json
{ "name": "Blue backpack", "location": "Central Library", "category": "Other",
  "status": "lost", "description": null, "zone": null,
  "latitude": 12.9, "longitude": 77.6 }
```

- `name` 2-120, `location` 2-120, `description` max 2000, `latitude` -90..90, `longitude` -180..180.
- `latitude`/`longitude` must be sent together or both omitted.
- `imagePublicId` is **not** accepted on create (`400 INVALID_IMAGE_PUBLIC_ID`). Create the item, then upload the photo.
- The server sets `reporterId` from the token, `referenceTag` (`REP-######` for lost, `REC-######` for found) and, for `found`, `recoveryState: "at_security"` and `custodyInfo: "Held at Security Desk"`.

`PATCH /api/items/:id` accepts a subset of the create fields plus
`recoveryState`, `custodyInfo` and `status` (staff only). Null handling:

- `null` clears `description`, `zone`, `imagePublicId`, `custodyInfo`.
- `null` on `latitude` and `longitude` together clears the coordinates; one alone returns `400 INVALID_COORDINATES`.
- `null` on `name`, `location`, `category`, `status`, `recoveryState` returns `400 VALIDATION_ERROR` (those fields cannot be cleared).
- An empty body returns `400`.
- `imagePublicId` must equal `retrivium/items/<itemId>/photo` for that item, otherwise `400 INVALID_IMAGE_PUBLIC_ID`.

`item` shape:

```json
{ "id": "…", "referenceTag": "REC-123456", "name": "…", "description": null,
  "category": "Other", "status": "found", "location": "…", "zone": null,
  "imagePublicId": null, "latitude": null, "longitude": null,
  "recoveryState": "at_security", "custodyInfo": "Held at Security Desk",
  "resolvedAt": null, "createdAt": "…", "updatedAt": "…", "reporterId": "…" }
```

`reporterId` is present on detail/create/update responses and on staff lists. It
is hidden from other students.

### Claims

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/claims` | Auth. Query: `mine=true`, `status`, `itemId`. Students only ever see their own claims |
| POST | `/api/claims` | Auth + origin. `{ itemId, notes, distinguishingFeatures?, knownContents?, contextDetails? }` |
| POST | `/api/claims/:id/approve` | `security`/`admin`, origin check, no body |
| POST | `/api/claims/:id/reject` | `security`/`admin`, origin check, `{ rejectionReason? }` |

- `notes` (proof of ownership) is required, 20-4000 characters.
- Optional evidence fields are max 1000 each; the serialized evidence blob must stay within 4000 characters.
- Claims are only accepted on `found` items that you did not report.
- A second active claim on the same item returns `409`.
- Approving sets the item to `recoveryState: "claim_approved"` and notifies the claimant. Rejecting sets `recoveryState: "at_security"` and notifies the claimant.
- Approve/reject answer `200 { data: { claim } }`.

`claim` shape:

```json
{ "id": "…", "itemId": "…", "claimantId": "…", "status": "pending",
  "notes": "{\"notes\":\"…\",\"distinguishingFeatures\":null,\"knownContents\":null,\"contextDetails\":null}",
  "rejectionReason": null, "reviewedBy": null, "reviewedAt": null,
  "createdAt": "…", "updatedAt": "…",
  "item": { "id": "…", "name": "…", "category": "…", "status": "found", "location": "…", "imagePublicId": null, "recoveryState": "at_security" },
  "claimant": { "id": "…", "email": "…", "fullName": "…", "studentId": null, "department": null, "year": null, "phone": null, "role": "student" },
  "reviewedByUser": null }
```

`notes` is the serialized evidence JSON, not plain text. The SPA already parses it.

### Security desk

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/security/items` | `security`/`admin`. Same list envelope and pagination as `/api/items`, campus-wide |
| GET | `/api/security/claims` | `security`/`admin`. `{ data: { claims } }` |
| POST | `/api/security/items/:id/handover` | `security`/`admin` + origin. `{ receiverId, claimId?, notes? }` |
| GET | `/api/security/items/:id/handover` | `security`/`admin`. `{ data: { handover } }` or `null` |

Handover:

- Requires an approved claim for the item (the newest one when `claimId` is omitted). A `pending`, `under_review` or `rejected` claim is refused with `400 No approved claim exists for this item.`
- `receiverId` must be the approved claimant, otherwise `403`. A malformed id is a `400 INVALID_IDENTIFIER`.
- Sets the item to `status: "resolved"`, `recoveryState: "handed_over"`, `resolvedAt`, writes the handover record and notifies the claimant, in one transaction. The notification is written on the same session, so a failure anywhere rolls back all three writes.
- Resolving the item is a conditional update (`status: "found"` and not already handed over). Two concurrent requests therefore produce one `201` and one refusal, never two records. MongoDB transient transaction errors are retried up to 3 times.
- Returns `201`. A second handover for a resolved item returns `400 Item is not a found item awaiting handover.`; `409` is returned when a record already exists or two requests race.
- **Transactions need a replica set.** MongoDB Atlas provides one; a standalone local `mongod` does not, and handover fails there.

### Notifications

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/notifications` | Auth. `{ data: { notifications } }`, newest first, caller only |
| PATCH | `/api/notifications/:id/read` | Auth. `{ data: { notification: { id, readAt, isRead: true } } }` |
| POST | `/api/notifications/read-all` | Auth. `{ data: { modifiedCount, message } }` |

`notification` = `{ id, type, title, message, relatedItemId, relatedClaimId, readAt, isRead, createdAt, updatedAt }`.
Types: `claim_approved`, `claim_rejected`, `item_handed_over`, `item_report_received`.
A malformed notification id returns `400 INVALID_IDENTIFIER`; another user's id returns `404`.

## 6. Image upload flow (Cloudinary)

1. Create the item first (`POST /api/items`).
2. `GET /api/items/upload-signature?itemId=<id>` (owner only) returns
   `{ signature, timestamp, cloudName, apiKey, publicId, uploadPreset }`.
   `publicId` is always `retrivium/items/<itemId>/photo`.
3. The browser posts the file directly to
   `https://api.cloudinary.com/v1_1/<cloudName>/image/upload` with `file`,
   `api_key`, `timestamp`, `public_id`, `signature` and, when configured,
   `upload_preset`.
4. `PATCH /api/items/:id` with `{ imagePublicId: "<public_id>" }` attaches the
   photo. The server accepts only that item's canonical id.
5. Display: `GET /api/items/image-url?publicId=<id>` returns a signed URL that
   expires after 300 seconds. The browser never receives a permanent URL.
6. Removal: `DELETE /api/items/image/<url-encoded publicId>` (owner only).

Without Cloudinary credentials every image endpoint answers
`503 IMAGE_UPLOAD_UNAVAILABLE`; the SPA shows a clear "photo uploads are not
configured" message and the report can still be submitted without a photo.

## 7. Known gaps and limitations

- Live Cloudinary upload, delivery and delete are **unverified**: no credentials are configured. The signature and canonical-id contract is code-reviewed and covered by tests that stop at the configuration gate.
- No profile-update endpoint: `avatarUrl`, `phone`, `department` and `year` cannot be changed after registration through the API today.
- No endpoint to list a user's handover history; only per-item lookups exist (staff route).
- There is no unread-count route (the service function exists but is not mounted); the SPA derives the count from the notification list.
- Notifications are not pushed. The SPA must poll or refresh after an action.
- `resolvedAt` cannot be set by a client; resolution comes from a staff status change or a handover.
- Every item route requires a signed-in user, so a logged-out browse page is not supported by the API.
- `referenceTag` is six random digits behind a unique index; a duplicate is retried automatically.

## 8. Local development and tests

```bash
# frontend
npm install
npm run dev            # http://localhost:5173

# backend
cd server
npm install
npm run dev            # http://localhost:5000
npm test               # needs NODE_ENV=test and TEST_MONGODB_URI
```

`npm test` runs HTTP integration tests (96 cases, 1 skipped while Cloudinary is
not configured). The run needs a replica set so claim and handover reviews can
use transactions. It refuses to start unless `NODE_ENV=test`,
`TEST_MONGODB_URI` is set and the database name is exactly `retrivium_test`. It
deletes only the ids it created.

## 9. Deployment configuration still required

1. MongoDB Atlas cluster (replica set) and the production database URI in `MONGODB_URI`.
2. `JWT_ACCESS_SECRET` of 48+ random bytes, unique to production.
3. `CLIENT_ORIGIN` set to the exact deployed frontend origin (no trailing slash, no wildcard).
4. `COOKIE_SAME_SITE=none` plus HTTPS when the SPA and API are on different origins.
5. `CLOUDINARY_*` credentials before photo uploads work.
6. `VITE_API_URL` set to the deployed API origin in the frontend build.
7. A host that runs `node server.js` on Node 20.19+ (or 22.12+), with the port supplied by `PORT`.
