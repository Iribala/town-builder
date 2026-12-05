# kibigia coordination — towns as atproto records

Draft coordination message for kibigia upstream. Filing options: a GitHub
issue on `Iribala/kibigia`, or (matching their planning-doc convention) as
`docs/planning/ATPROTO-TOWN-OWNERSHIP.md` next to `DECIDE-ROADMAP.md`. Strip
this preamble before filing.

---

## Title

**Coordination: town ownership on atproto — namespace (`org.kibigia.town`), DID identity, and ownership mirroring (from the town-builder repo)**

## TL;DR

The town-builder repo (`Iribala/town-builder`) is adding **town ownership
tied to atproto accounts** (Bluesky-style identity, room/tangled precedent).
Your app stays the canonical data store and auth provider — the only things
we're asking for are:

1. **Namespace approval** — can we define our town-ownership records under
   `org.kibigia.*` (the lexicon root your ATProto-Spaces roadmap already
   picks), i.e. `org.kibigia.town` + `org.kibigia.town.snapshot`?
2. **Standalone DID claim timing** — your `docs/planning/ATPROTO-SPACES.md`
   now decouples `did`/`pds_url` on `CustomUser` + ATProto OAuth into a
   standalone Phase 0 prerequisite (independent of Spaces alpha). When that
   lands, a `did` claim on the town-builder JWT makes ownership verification
   instantaneous on our side. Until then we have a zero-upstream-change
   fallback (claim-and-verify), so nothing about our phases 1–2 is blocked
   on you.
3. **(Optional) ownership mirroring** — when you add `Town.owner` (nullable),
   town-owned towns get "owned by" surfaced in kibigia's own UI. Not
   required; our runtime gate doesn't depend on it.

None of the above changes any existing kibigia contract: the exchange flow,
JWT shape (beyond optionally adding a claim), TownViewSet mutability, or
`layout_data` schema stay as they are.

## Background: what town-builder is building

A verification-and-plan writeup lives at
`Iribala/town-builder` → `docs/plans/atproto-towns.md`. Short version:
ownership of a town becomes a **small public record in the owner's atproto
PDS repository** (`at://<owner-did>/org.kibigia.town/<rkey>`), pointing back
at kibigia's `town_id` and the town-builder host. Three-layer model:

```
kibigia/Django   = canonical data store + account provider (as today)
town-builder     = realtime runtime + write gate (Redis `town_owner` index)
user's atproto   = decentralized ownership claims + public discovery
```

Proposed record (for review — nothing is written until we agree on NSIDs):

```jsonc
{
  "$type": "org.kibigia.town",
  "townId":   "84",                          // your Town.pk — canonical for data
  "instance": "springfield-main",            // mirror of Town.instance_id
  "uri":      "https://<town-builder-host>/?town_id=84",
  "knot":     "town-builder.example.com",    // town-builder host serving the live town
  "name": "Riverside",
  "description": "",
  "latitude": 48.86, "longitude": 2.35,
  "population": 1234,
  "createdAt": "...", "updatedAt": "..."
}
```

Design precedents: tangled's `sh.tangled.repo` (ownership record with host
pointer, server-verifiable), flo-bit's room (`putRecord` from the browser),
atmo-games (granular OAuth scopes). We deliberately do **not** put
`layout_data` in the record — it lives in `Town.layout_data` (Django) — the
record is metadata/ownership only.

How this relates to your Spaces roadmap (distinct authority directions):
a resident's `org.kibigia.town` record is a **user-owned 3D workspace**
living in the resident's personal PDS, whereas a future municipal **Town
Space Authority** (`did:plc:town-...`) is an **institution-owned DID**
governing official town deliberation. Keeping those two concepts separate
avoids conflating a user's creative town layout with municipal authority
later, while still sharing the same `org.kibigia.*` namespace and resident
DID identity layer. Note also that build/write ACLs stay server-side in
Redis (not in PDS records), matching the Tangled v1.15 lesson.

## Ask 1 — namespace: `org.kibigia.*`

Your `docs/planning/ATPROTO-SPACES.md` drafts decision lexicons under
`org.kibigia.decision.*` — so we've adopted `org.kibigia.town` and
`org.kibigia.town.snapshot` in our plan for town metadata (and Kukicha's
ecosystem doc retires `sh.kukicha.civic.*` so civic lexicons live solely
under `org.kibigia.*` or upstream `community.lexicon.*`).

Two things to confirm:

- **Domain authority** — the NSID `org.kibigia` reverses to `kibigia.org`
  (your default `DEFAULT_FROM_EMAIL` = `noreply@kibigia.org` suggests it's
  under project control). Please confirm this domain is the project's to
  publish under, and that a town record type sibling to the decision
  lexicons is welcome in the namespace.
- **Alternative** — if `kibigia.org` isn't settled or makes ownership look
  kibigia-owned rather than app-owned, our fallback is a type under our own
  deployment domain (record format is otherwise identical; NSID is the only
  change).

The record key naming matters before first write (lexicon "show your
work" publication, tangled-style, in `town-builder/lexicons/`).

## Ask 2 — DID identity claim timing

Your standalone DID Identity phase (`docs/planning/ATPROTO-SPACES.md` Phase 0) includes:

> **ATProto OAuth / DID Auth**: Allow users to authenticate via their ATProto
> handle or DID … **Link CustomUser to DID**: Add `did` and `pds_url` fields
> to `accounts.CustomUser`.

From the town-builder side, when the town-builder JWT gains a `did` claim
(`generate_town_builder_token` in `issues/views/town_builder.py`), DID
ownership is as authenticated to us as the rest of the token — no separate
verification round trip, no tokens shipped to our backend in plaintext.

Two recommended paths (plus one discouraged shortcut noted for completeness):

- **(a) Standalone ATProto OAuth in kibigia (preferred)** — decoupled from
  Spaces alpha (`docs/planning/ATPROTO-SPACES.md` Phase 0): DPoP-bound OAuth
  sets `CustomUser.did` and `pds_url`, and `generate_town_builder_token`
  includes the `did` claim. Keeps civic account linking off the public
  firehose and makes our claim first-party without waiting on Spaces.
- **(c) No upstream change** (our fallback, can work without waiting on
  upstream): the town-builder
  client does room-style browser OAuth itself, writes the ownership record,
  and our server **verifies out-of-band** — resolve the DID's PDS, read
  `org.kibigia.town/<townId>`, and check `townId`/`knot` match us before
  binding ownership. Until then a claim is treated as `pending`, and the
  town stays in the current open-build behavior. One note for later: if you
  land (a), the `pending`-to-verified transition is simply
  short-circuited by claim presence, and (c) quietly retires.
- *(Discouraged) Public Bluesky verification post*: asking a resident to post
  a verification code publicly so `issues/utils/bluesky.py` can match it avoids
  OAuth, but broadcasts their link to a local civic instance onto the global
  public firehose — conflicting with Kibigia's local-privacy goals. Avoid
  unless strictly opt-in for public accounts.

We'll implement (c) unconditionally because it's free; (a) reduces
latency and removes a client-side OAuth surface. No action required from you
to start.

## Ask 3 (optional) — upstream ownership mirroring

`Town` currently carries **no owner/membership field** — the ViewSet
docstring says "Any authenticated user can mutate (town-builder integration
contract)" and read access is open. When you're ready, a nullable
`Town.owner` FK (or `TownMembership` M2M with later-roles) would let
kibigia's UI show "owned by" and match residency. Until then, ownership
lives only in our Redis `town_owner:<town_id> → did` index + the user's
PDS record, and kibigia's contract is untouched (unclaimed towns stay
creatable/updatable by any authenticated user — the `pending` rows never
restrict Django).

Related but separate: `UserProfile.selected_town` stays what it is
(engagement/"where I am"), i.e. not ownership — no need for an upstream
migration to distinguish them now; we'll just always key by Django
`user_id` on the mirrors.

## Notes on multi-instance deployment

Your `Town.instance_id` (multi-town pilot architecture) is mirrored into
every record's `instance` field, so a user's DID can hold town records
pointing at different kibigia deployments simultaneously (e.g. a
`springfield-main` town and a `capital-01` town as separate records). If
more than one kibigia deployment is live long-term, the `uri` + `knot`
fields (town-builder host) are how we keep records distinct.

## What we're providing back

- **Resident DID + PDS proving ground** — exercises `org.kibigia.*` record
  schemas, handle/DID resolution, and `CustomUser.did` JWT handoff on stable
  ATProto today, independent of Spaces alpha (while keeping user-owned town
  workspaces cleanly separate from future municipal Space Authority DIDs).
- **Spectator/gallery mode** — public read-only views come straight from a
  DID's PDS records, no session against kibigia or town-builder required.
- **Snapshot export** — our snapshot feature zstd-encodes layout JSON to
  atproto blobs, which is a working precursor to the exportable CAR-file
  archives your Spaces Phase 3 ("Dual-Write Support") depends on.

## Test touchpoints (for whoever ends up implementing)

- `issues/test_town_builder_integration.py`:
  `test_jwt_contains_required_claims`, `test_token_contains_username`,
  etc. — all unchanged by asks 1–2 unless the `did` claim lands, in which
  case we'd extend with counter-examples (e.g.
  `test_jwt_contains_did_claim_when_linked`,
  `test_jwt_omits_did_claim_when_unlinked`).
- Our side: `internal/services/auth/auth_test.kuki` handles the `did`-claim
  read; storage gets per-town weave tests (already specced in our plan).

## Open questions for you

1. Namespace: confirm `org.kibigia.*` authority + welcome for
   `org.kibigia.town`? (Ask 1)
2. DID claim: schedule standalone ATProto OAuth + `CustomUser.did` (Phase 0,
   decoupled from Spaces alpha), or let our claim-and-verify fallback (c)
   stand for now? (Ask 2)
3. Timescale: would upstream `Town.owner` mirroring make sense on a ticket of
   its own (nullable PKs both; UI/buttons from `town_id`), or should we
   chase it later? (Ask 3)
4. Does kibigia (the project itself) have, or plan, an *organizational* DID
   (e.g. for the town Space Authorities in your Spaces-side design)? Our
   record design only needs user DIDs, but sharing one convention across
   both repos would avoid lexicon churn when Space Authorities arrive.

## Contact

Big-picture plan (source of truth on our side): town-builder repo,
`docs/plans/atproto-towns.md`. We're happy to review any kibigia-side draft
of the DID-claim work, and we'll keep the two repos' docs cross-referenced
so neither drifts.
