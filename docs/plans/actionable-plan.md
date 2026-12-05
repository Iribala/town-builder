# Actionable Roadmap — Towns on atproto + Place-Grounded

**Last audited: 2026-12-05.** This is the execution checklist and current
status source of truth. The research documents retain useful background, but
their checkboxes and "current state" prose are historical.

Combined, dependency-ordered plan merging
[`atproto-towns.md`](./atproto-towns.md) (identity/ownership/snapshots/gallery)
and [`place-grounded-towns.md`](./place-grounded-towns.md) (SSE delta correctness,
per-town storage, real-place terrain, spectator view). Workstream 1 corresponds
to the old Phase 0, Workstream 2 to Phase 1, Workstream 3 to Phase 1B,
Workstream 4 to Phases 2/2.5, and Workstream 5 to Phases 3–5.

Vision: a persistent, identity-backed, portable 3D artifact representing one
specific real community, co-edited by residents and AI, and viewable by anyone —
with the town's real OSM context as an immutable backdrop and its edits as
attributable, owner-gated operations.

## Standing rules

- `routes → services → storage`. New code lives in `internal/services/<name>/`
  and `internal/routes/<name>/`. Sources are `.kuki`; brewed `.go` files are
  gitignored build artifacts produced by `./scripts/brew.sh`.
- Always normalize layout data via `internal/normalization.Normalize()` before
  persistence or broadcast.
- Storage is Redis-primary with in-memory fallback. Tests use
  `storage.SetClient(empty)` + `storage.ResetMemory()` and
  `httptest.NewServer` over `router.NewMux()`.
- Outbound HTTP / file paths go through `internal/utils/security/` and
  `settings.AllowedApiDomains`.
- Paths and stable IDs, not meshes, cross the wire or enter snapshots
  (reconstructibility principle).
- Never treat a client-supplied DID as proof of ownership. Ownership comes from
  a verified JWT claim or a verified PDS record.
- Keep cursor/presence identity (`username`) separate from ownership identity
  (`did`).

## Status legend and verified baseline

- `[x]` complete and checked against current source
- `[~]` partially implemented; details follow the checkbox
- `[ ]` open
- `P?` = optional; starts only after its prerequisites

Baseline checks on 2026-12-05:

- `go test ./...` passes.
- `./scripts/test-js.sh` (or `node --test tests/js/*.test.cjs`) passes all 43
  frontend tests; the script now uses an explicit glob and fails fast when no
  test files are found.
- Workstream 1 is complete: stable IDs survive saves, SSE envelopes carry
  `seq` plus actor/did metadata, and auth/SSE/save regressions are covered.
- Token boot, the HttpOnly SSE-cookie endpoint, DID-claim parsing, SSE delta
  application, keyed-storage primitives, terrain service/route scaffolding, and
  local ownership-index routes exist.
- The per-town runtime data plane, real OSM rendering, browser OAuth, PDS record
  writes, and public spectator view remain **not** complete.

## Workstream 1 — correctness and test foundation

*Old Phase 0. Do this first: later ACL, attribution, and ownership work depends
on stable object identity and trustworthy event metadata.*

### 1.1 Repair the frontend test entry point — complete

- [x] `scripts/test-js.sh` now passes `tests/js/*.test.cjs` instead of
      `tests/js/`.
- [x] `AGENTS.md`, `README.md`, `scripts/README.md`, and this plan use the same
      working command.
- [x] The script enables `nullglob` and exits non-zero when no test files are
      discovered, so CI cannot silently run an empty suite.

### 1.2 Make stable IDs survive the UI save round-trip — complete

Implemented: `buildSaveItems()` sends existing `userData.id` values plus a
stable per-session `client_id`. The save route assigns/preserves IDs with
`normalization.EnsureID`, strips the temporary client key, and returns an
additive `ids: [{client_id, id}]` mapping. `saveSceneToServer` applies that
mapping immediately, so a subsequent `full` broadcast matches objects by server
ID rather than array position.

- [x] Include the existing `userData.id` in every object sent by `onSaveScene`.
- [x] Preserve supplied IDs during normalization; mint only when an ID is absent.
- [x] Return the explicit ID mapping from `/api/town/save`.
- [x] Reconcile returned IDs onto local `placedObjects` immediately after save.
- [x] Ensure the `full` broadcast and subsequent saves use those same IDs.
- [x] Server save-with-IDs round-trip and JS
      `save → response → full broadcast` regressions prove no duplication or ID
      churn.

### 1.3 Complete and test the SSE envelope — complete

Implemented: `events.New`, `events.Full`, and `events.Stamp` centralize `seq`,
`actor`, and `did`. User-caused mutations carry the authenticated actor;
system-generated events use explicit empty actor/did values. `BroadcastSSE`
and direct SSE writes stamp the same contract.

- [x] Define required envelope fields by event type: `seq` on every event;
      `actor`/`did` on every user-caused mutation; explicit empty/system values
      where no user actor exists.
- [x] Centralize envelope construction so route handlers cannot accidentally
      omit required metadata.
- [x] Cover the initial `users`/`full` events and town, building, batch, history,
      snapshot, cursor, name, driver, edit, and delete paths.
- [x] Add route/integration assertions for envelope fields and JS tests for
      applying the resulting events.
- [x] Keep `seq` process-monotonic until a durable/per-town sequencing design is
      justified; do not imply it is a cross-restart cursor.

### 1.4 Lock down auth behavior with regressions — complete

- [x] Add route coverage for `POST /api/auth/sse-cookie`: bearer required,
      cookie is HttpOnly/SameSite=Strict, and `/events` rejects a missing or
      invalid cookie when JWT auth is enabled.
- [x] Add `did`-claim parsing cases to `internal/services/auth/auth_test.kuki`,
      including a token with no `did`.
- [x] Add a frontend boot regression proving the embedded token reaches
      `setToken(...)` through `applyServerEmbed`.
- [x] Verify a real JWT-enabled SSE flow: a valid cookie connects and receives
      the initial envelope without 401s.

**Workstream 1 acceptance: met on 2026-12-05.** A JWT-authenticated user can
load and edit; saves preserve IDs; a save followed by a `full` broadcast neither
duplicates objects nor changes their IDs; all events satisfy the documented
envelope; the standard frontend test command discovers and passes the suite.

## Workstream 2 — per-town runtime data plane

*Old Phase 1. Keyed storage helpers already exist, but most runtime reads and
writes still call `CurrentTown()` → `storage.Get("")`. Two town IDs are therefore
not isolated across the normal editing surface.*

### 2.1 Define one server-side town-scope resolver

- [ ] Introduce a service-level town-scope resolver used by every route. Prefer
      the signed JWT `town_id` claim when present.
- [ ] Treat any client-supplied `town_id` as a selector, not authority: validate
      its type and authorize it before reading or writing.
- [ ] Preserve `""` as the explicitly supported legacy/global town for backward
      compatibility; do not silently map an arbitrary missing ID to an owned
      town.
- [ ] Define behavior for DID-less development tokens and production tokens.
      Production authorization must fail closed.
- [ ] Document the request/SSE contract for selecting a town.

### 2.2 Thread town identity through all operations

- [ ] Change town-document access from no-argument `CurrentTown()` to an
      explicit town-scoped API, keeping a clearly named legacy wrapper only if
      still needed.
- [ ] Migrate town get/update/save/load/edit/delete, buildings, batch, scene,
      query, history, snapshots, and restore paths.
- [ ] Move snapshot/history metadata and payloads to town-scoped keys; preserve
      legacy global data for migration/read compatibility.
- [ ] Include `town_id` in SSE envelopes and enforce town-scoped fan-out. A
      client subscribed to one town must never receive another town's events.
- [ ] Scope cursor/presence events to the same town.
- [ ] Add per-town synchronization around read-modify-write mutations so two
      concurrent editors do not silently overwrite each other's objects.
- [ ] Keep route packages behind services; do not reintroduce direct
      `internal/storage` imports.

### 2.3 Finish listing routes and observability

- [x] `GET /api/towns/mine` and `GET /api/towns/by-owner/{did}` skeletons exist.
- [ ] Require an exact caller-DID match for `by-owner`; a production token with
      no DID must not enumerate arbitrary DIDs. Permit a legacy bypass only in
      explicitly disabled-auth development mode.
- [ ] Resolve the legacy `SearchTownByName` fallthrough requirement. Do not
      invent a DID→legacy-town mapping; either define username-based `/mine`
      behavior or remove that requirement from the roadmap.
- [ ] Add route tests for both listing endpoints and storage unit tests for
      multi-town isolation, owner indexes, and reverse lookup.
- [~] `/healthz` reports `sse_clients` and `storage_backend`, but
      `sse_clients` currently counts distinct non-empty presence names rather
      than connections.
- [ ] Report actual SSE connection count, snapshot count, pub/sub subscription
      health, and a defined last-publish/last-receive lag measurement.
- [ ] Add health route tests.

**Workstream 2 acceptance:** two town IDs can be edited, saved, restored,
queried, and subscribed independently; no storage, history, snapshot, cursor,
or SSE data crosses between them; the legacy global town remains explicitly
readable; listing authorization fails closed; health metrics describe real
connections and town-scoped state.

## Workstream 3 — real-place terrain

*Old Phase 1B. The terrain service, versioned cache, authenticated route, and
OSM attribution footer exist. The browser still renders only a generic grid, so
the original acceptance criterion is not met.*

### 3.1 Settle the product/API decisions

- [ ] Existing-vs-proposed layers: show both by default, provide an accessible
      layer toggle, and keep OSM geometry immutable/unselectable. Proposed
      buildings must never modify the cached OSM backdrop.
- [ ] Keep existing `/api/query/spatial/*` units stable for compatibility.
      Treat geographic/metre queries as a separately versioned API after the
      scene's local-metre transform is specified.
- [ ] Keep derived OSM geometry out of snapshots and PDS records. Retain visible
      "© OpenStreetMap contributors" attribution and document ODbL/provenance
      obligations for any future public derived-data export.

### 3.2 Render and verify the backdrop

- [x] `internal/services/terrain/`: Web Mercator `TileXY`, allowlisted fetch,
      versioned cache key, and schema version.
- [x] `internal/routes/terrain/`: authenticated
      `GET /api/terrain/{z}/{x}/{y}` with cache headers and optional allowlisted
      `src`.
- [x] Visible OSM attribution in `templates/index.html`.
- [ ] Use the current town's latitude/longitude to select a tile and establish a
      local-metre scene transform.
- [ ] Fetch through the authenticated terrain route and render immutable
      footprints/water/roads beneath user proposals; replace or supplement the
      generic `GridHelper` honestly.
- [ ] Quantize/simplify geometry and enforce a documented tile-size budget
      suitable for a civic iframe; keep cache/version behavior explicit.
- [ ] Decide the spectator terrain path separately. Do not make the authenticated
      editor endpoint public merely to support a later gallery.
- [ ] Add terrain service/route tests, attribution assertions, JS transform and
      layer-toggle tests, and a manual browser check for visual separation and
      attribution legibility.

**Workstream 3 acceptance:** a town launched with lat/long renders a correctly
positioned immutable OSM context with visible credit; users can distinguish
existing from proposed geometry; snapshots remain small and contain no derived
OSM meshes.

## Workstream 4 — atproto ownership, OAuth, discovery, and spectator view

*Old Phases 2 and 2.5. Depends on Workstreams 1–2. Route/resolution skeletons
and vendored atcute assets exist, but the end-to-end browser flow is not
operational.*

### 4.1 Freeze the ownership contract first

- [ ] Preserve the current secure rule: raw `owner_did`/`ownerDid` request fields
      are hints only and never establish ownership.
- [ ] Define persisted `unowned` → `pending` → `verified` states and migration
      behavior for existing `town_owner:<townID>` entries.
- [ ] Option A (preferred): a `did` claim issued by kibigia verifies through the
      existing JWT trust anchor. Current code can claim an unowned town after a
      successful Django write; specify when that becomes `verified` versus
      `pending`.
- [ ] Option B (independent fallback): the browser writes
      `org.kibigia.town/<townId>`; the server resolves the DID's PDS and verifies
      `townId`, `knot`, record author, and current CID before binding ownership.
- [ ] Enforce first-verified-record-wins atomically. Re-claim requires an
      observable owner release (`deleteRecord` or an explicit server operation).
- [ ] Keep pending towns' write behavior explicit and safe; never let a pending
      claim silently become ownership without verification.
- [ ] Publish/review the `org.kibigia.town` and
      `org.kibigia.town.snapshot` lexicon schemas before production writes.
- [ ] File `kibigia-coordination.md` upstream: confirm `org.kibigia.*` authority,
      standalone DID-claim timing in kibigia's Phase 0, and optional `Town.owner`
      mirroring. Keep user-owned workspace DIDs distinct from future municipal
      Space Authority DIDs.

### 4.2 Repair browser OAuth against the vendored atcute API

Current `static/js/atproto.js` is nonfunctional: it omits required client
configuration/target, uses the wrong callback location and finalize argument,
stores/reads the wrong session shape, imports a nonexistent `com` export, and
constructs `Client` with the wrong handler type.

- [ ] Serve a **public-client** metadata document at a browser-specific URL
      (for example `{{.RootPath}}/atproto/client-metadata.json`) and a real
      `/atproto/callback` route. This client ID/metadata is distinct from the
      confidential server client in Workstream 5.2; do not reuse one document
      for `none` and `private_key_jwt` auth. Use HTTPS in deployment and the
      library's loopback form on `127.0.0.1` in development.
- [ ] Call `configureOAuth` with the correct target/session APIs
      (`OAuthUserAgent`/`getSession`); persist the actual session and DID.
- [ ] Parse fragment-mode callback parameters with `URLSearchParams`, clean the
      URL without consuming kibigia's separate auth-code callback, and surface
      failures in the UI instead of swallowing them.
- [ ] Handle iframe embedding by opening OAuth in a top-level window/popup when
      `window.self !== window.top`.
- [ ] Resolve the strict-CSP design before shipping: proxy public atproto reads
      through validated server endpoints and/or issue a per-session
      `connect-src` for exact resolved HTTPS origins. Do not silently add `*` or
      unrestricted `https:`.
- [ ] Add JS tests for configuration, callback parsing, session restoration,
      logout, and error states.

### 4.3 Implement PDS records and real discovery

- [ ] Add `internal/services/atproto/` PDS `getRecord`/`listRecords` support with
      SSRF-safe URL handling, bounded response bodies, and TTL caching for
      handle/DID/PDS/record resolution.
- [ ] Save order: persist the town locally/Django first, then write the small
      ownership record with rkey `<townId>`, then verify/bind it. Surface a PDS
      failure and provide a retry path; never report full success silently.
- [ ] On update, read the current record and use `swapRecord: <cid>` CAS so two
      writers cannot clobber each other. Use a generated/reviewed lexicon client
      (candidate for `genlexicon --emit=client`) or direct XRPC calls with the
      correct authenticated agent.
- [ ] Replace count-only `/atproto/towns/{did}` with the verified public record
      list filtered by this server's `knot`; return 404 when none exist. Keep
      private local ownership mappings private.
- [ ] Replace `/atproto/view/{did}` with the read-only gallery/view or an
      explicit redirect to it.
- [ ] Implement spectator rendering from a public-by-design scene/snapshot read
      model: no SSE, no presence, no mutation, and no Redis write path.
- [ ] Add mocked identity/PDS/list-filtering tests, record verification tests,
      CAS failure tests, and anonymous spectator route tests.

**Workstream 4 acceptance:** a user can link an atproto account, save a town,
and produce a verifiable ownership record; a different visitor can resolve
handle → DID → PDS records and view that town read-only; failed/pending claims
never grant owner writes; spectator routes expose no live mutation channel.

## Workstream 5 — ACLs, PDS snapshots, and public indexing (P?)

*Old Phases 3–5. Do not start until Workstreams 1–4 pass. These are three
separate releases, not one large atproto change.*

### 5.1 Server-side build permissions

- [ ] Add `town_acl:<townID>` storage and a service-level authorization API for
      owner/collaborator roles.
- [ ] Enforce it on every town-scoped read/write that requires authorization,
      including buildings, batch, history, snapshots, restore, and SSE connect.
- [ ] Keep PDS `collaborators` metadata display-only; Redis/server state is the
      enforcement source of truth.
- [ ] Implement the three UI modes: spectator (static, no SSE), guest (gated
      writes + presence), owner (full control).
- [ ] Add non-owner/collaborator/cross-town authorization tests.

**Acceptance:** non-owner writes are rejected server-side even if the UI is
bypassed; collaborator metadata cannot grant itself permissions.

### 5.2 Confidential server OAuth and snapshots → PDS blobs

- [ ] Gate this release on `kukicha.org/atproto` availability/API review (per
      `~/ATPROTO-ECOSYSTEM.md` D4). Do not import indigo directly unless that
      platform decision changes.
- [ ] Implement confidential OAuth/DPoP through the shared module's
      `ClientApp`/callback/resume/session helpers, with Redis session expiry,
      inactivity TTL, and a small LRU.
- [ ] Serve the **confidential server client's** metadata at
      `{{.RootPath}}/oauth/client-metadata.json` and its JWKS at
      `/oauth/jwks.json`; use `NewLocalhostConfig` with `127.0.0.1` in
      development. Keep this client ID and metadata separate from the browser
      public client in Workstream 4.2.
- [ ] On snapshot create: canonicalize → zstd → `UploadBlob` → `putRecord`
      `org.kibigia.town.snapshot`; on restore: read record → `GetBlob` → verify
      integrity/shape → existing town load path.
- [ ] Use CAS on record updates and keep spectator rendering read-only/no SSE.
- [ ] Add mocked OAuth/session expiry, blob round-trip, malformed blob, and
      restore authorization tests.

**Acceptance:** a server-held session writes ownership/snapshot records and a
PDS snapshot restores identically without trusting unverified record data.

### 5.3 Jetstream-backed public gallery

- [ ] Subscribe with `kukicha.org/atproto` `jetstream.Subscribe` +
      `CursorStore`, filtered to `org.kibigia.town`, with durable cursor,
      reconnect/backoff, and collection dispatch.
- [ ] Verify every record before listing: resolve the author/PDS, confirm the
      town's `townId` + `knot`, and reject unverified claims.
- [ ] Observe owner `deleteRecord`/release events and update gallery/ownership
      state without treating a firehose event as self-authenticating.
- [ ] Keep public gallery reads free of SSE and Redis writes.
- [ ] Add cursor resume, reconnect, forged-record rejection, delete/release, and
      duplicate-event tests.

**Acceptance:** the public gallery lists verified towns on this server without
scraping user PDSes and converges correctly after reconnects/deletes.

## Delivery order and parallelization

1. Workstream 1 is the mandatory correctness baseline.
2. Workstream 2 is the mandatory multi-town/security foundation.
3. Workstream 3 can run in parallel with Workstream 4 design after Workstream 2,
   but terrain rendering must not delay the ownership trust decision.
4. Workstream 4 ships only after its external namespace/identity questions and
   CSP strategy are settled.
5. Workstream 5 proceeds in order: ACLs → PDS snapshots → Jetstream gallery.

Every workstream must leave `go test ./...` and the frontend suite green, brew
changed `.kuki` sources, update this checklist, and update `ARCHITECTURE.md`
when routes or data ownership change.

## Risks / notes

- Public gallery/spectator surfaces are public by design; expose only intended
  records/snapshots, with no SSE and no Redis write path.
- Namespace authority must be confirmed before the first production record
  write. Development may use explicitly configured test NSIDs.
- Keep `org.kibigia.town` tiny (metadata + pointers). Layouts stay in
  Redis/Django; PDS snapshots are for explicit full-state exports.
- OSM tiles must be simplified/quantized/compressed/cached for a civic iframe;
  visible ODbL attribution is non-negotiable.
- First-verified-record-wins needs an atomic compare/set, not a read-then-write
  race.
- Browser OAuth inside an iframe must escape to a top-level context.
- `seq` is currently process-local, not a durable Jetstream-style cursor.

## References

- Research originals: `docs/plans/atproto-towns.md`,
  `docs/plans/place-grounded-towns.md`.
- Upstream coordination draft: `docs/plans/kibigia-coordination.md`.
- Current security findings/remediation history:
  `docs/SECURITY_REVIEW.md`.
- Build/brew constraints: `AGENTS.md` and `docs/plans/kukicha-port.md`.
