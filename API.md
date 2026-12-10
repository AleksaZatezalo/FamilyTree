# FamilyTree API

REST API behind the FamilyTree web app. Everything the UI does goes through it, so you can script it too.

- **Base URL:** `http://localhost:3000/api` (use the `PORT` from your `.env`)
- **Interactive docs:** `/api/docs` (Swagger UI) and `/api/openapi.json` (OpenAPI 3.1) while the app is running
- **Format:** JSON in, JSON out. Send `Content-Type: application/json` on requests with a body.

## Contents

- [Conventions](#conventions)
- [Security](#security)
- [Data model](#data-model)
- [Endpoints](#endpoints)
  - [Health](#health)
  - [Families](#families)
  - [Members](#members)
  - [Relationships](#relationships)
  - [Export](#export)
- [Rules and limits](#rules-and-limits)
- [Example session](#example-session)

## Conventions

| Topic         | Rule                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| Ids           | UUIDs. They are compared case-insensitively and always returned in lower case.                         |
| Dates         | Calendar dates are `YYYY-MM-DD` (real dates only: `2023-02-29` is rejected).                           |
| Timestamps    | ISO 8601 in UTC, e.g. `2026-12-09T14:05:09.123Z`.                                                      |
| Text          | Leading and trailing whitespace is trimmed; empty text is stored as `null`.                            |
| Updates       | `PUT` changes only the fields you send. Send `null` (or `""`) to clear an optional field.              |
| Strictness    | Unknown fields are rejected with `400`. Internal fields (`id`, `familyId`, `isFounder`, ...) are read-only. |
| Body size     | Request bodies are limited to 256 KB.                                                                  |
| Empty replies | Successful `DELETE` requests answer `204 No Content`.                                                  |

### Errors

Every error has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request is invalid",
    "details": [{ "path": "foundingMember.firstName", "message": "First name is required" }]
  }
}
```

`details` is only present for validation errors; `path` points at the offending field.

| Status | `code`                                    | Meaning                                                                                       |
| ------ | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`                        | A field is missing, malformed or unknown.                                                     |
| 400    | `BAD_REQUEST`                             | The request is well-formed but breaks a rule (e.g. a member as their own parent).             |
| 400    | `INVALID_JSON`                            | The body is not valid JSON.                                                                   |
| 403    | `ORIGIN_NOT_ALLOWED`                      | Cross-site `Origin` header (see [Security](#security)).                                       |
| 404    | `NOT_FOUND`                               | The family, member or relationship does not exist (or belongs to another family).             |
| 409    | `CONFLICT`                                | The change contradicts existing data: duplicate link, cycle, a third biological parent, ...   |
| 413    | `PAYLOAD_TOO_LARGE`                       | The body is larger than 256 KB.                                                               |
| 421    | `HOST_NOT_ALLOWED`                        | The `Host` header is not in the allow-list (see [Security](#security)).                       |
| 500    | `INTERNAL_ERROR`                          | Something unexpected happened. Details are logged on the server, never sent to the client.    |
| 503    | _(health body)_                           | The database is unreachable (`GET /health` only).                                             |

## Security

The app has **no login**. It is designed to run on the machine you use it from, and the compose files publish it on `127.0.0.1` only. As defence in depth, the API also:

- answers only requests whose `Host` header is `localhost`, `127.0.0.1` or `[::1]`, and rejects every other host with `421`. This stops DNS-rebinding attacks from a web page you happen to visit. Add more names with the `ALLOWED_HOSTS` environment variable (comma separated) if you put the app behind a reverse proxy that handles authentication;
- rejects requests carrying an `Origin` header for any other host with `403` (cross-site requests). There is no CORS: the UI and API share one origin;
- validates every input strictly (unknown fields are errors) and uses parameterised queries only;
- never includes stack traces or database details in responses;
- sets security headers (CSP, `X-Content-Type-Options`, `X-Frame-Options`, ...).

## Data model

Two primitives are stored; everything else is derived.

**Member**

| Field                          | Type                                         | Notes                                                                                    |
| ------------------------------ | -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `id`, `familyId`               | uuid                                         | Read-only.                                                                               |
| `firstName`                    | string, 1-100                                | Required.                                                                                |
| `lastName`, `maidenName`       | string ≤ 100, nullable                       |                                                                                          |
| `gender`                       | `MALE` \| `FEMALE` \| `OTHER` \| `UNKNOWN`   | Default `UNKNOWN`.                                                                       |
| `birthDate`, `deathDate`       | `YYYY-MM-DD`, nullable                       | A death cannot be before the birth.                                                      |
| `birthYear`, `deathYear`       | integer 1000-9999, nullable                  | For when only the year is known. A birth or death is recorded either as a date or as a year, never both: sending both is rejected, and setting one replaces the other. |
| `birthPlace`, `deathPlace`     | string ≤ 200, nullable                       |                                                                                          |
| `isLiving`                     | boolean                                      | Default `true`, or `false` when a death date or year is given. A death date or year and `isLiving: true` together are rejected. |
| `notes`                        | string ≤ 5000, nullable                      |                                                                                          |
| `isFounder`                    | boolean                                      | Read-only. The member created together with the family.                                  |
| `isPlaceholder`                | boolean                                      | Read-only. `true` for the "Unknown" parent created for siblings; editing it clears the flag. |
| `createdAt`, `updatedAt`       | timestamp                                    | Read-only.                                                                               |

**Relationship**

| `type`         | `fromId` / `toId`                             | Details                                                                                   |
| -------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `PARENT_CHILD` | `fromId` is the parent, `toId` the child      | `parentalType`: `BIOLOGICAL` (default), `ADOPTIVE`, `STEP` or `FOSTER`.                   |
| `PARTNERSHIP`  | An unordered pair, stored with `fromId < toId` | `partnerStatus`: `MARRIED` (default), `PARTNERED`, `DIVORCED` or `SEPARATED`; optional `startDate` and `endDate`. |

**Derived data**, computed from the two primitives:

- **Generation** (`generation` on every member of a family response). Moving to a parent is one generation up, to a child one down, to a partner no change. Each group of connected people is numbered so that its top-most ancestor is generation **1**; partners always share a generation, even when one of them has far more known ancestors than the other. A person with no relationships is generation 1.
- **Siblings** share at least one biological or adoptive parent (`half: true` when not all parents are shared).
- **Grandparents, grandchildren, aunts and uncles, nieces and nephews, cousins** follow from parents, children and siblings.
- **Step and foster** parents are listed as parents but do not create siblings, cousins, etc.

## Endpoints

### Health

`GET /health`

`200` while the database answers, `503` otherwise:

```json
{ "status": "ok", "database": "up", "uptimeSeconds": 42 }
```

### Families

| Method   | Path            | Description                                        | Success |
| -------- | --------------- | -------------------------------------------------- | ------- |
| `GET`    | `/families`     | List all families, newest first                    | `200`   |
| `POST`   | `/families`     | Create a family with its founding member           | `201`   |
| `GET`    | `/families/:id` | Family with all members, relationships, generations | `200`   |
| `PUT`    | `/families/:id` | Rename / change the description                    | `200`   |
| `DELETE` | `/families/:id` | Delete the family and everything in it             | `204`   |

**Create a family**

```http
POST /api/families
```

```json
{
  "name": "The Novaks",
  "description": "From Zagreb",
  "foundingMember": {
    "firstName": "Anton",
    "lastName": "Novak",
    "gender": "MALE",
    "birthDate": "1950-03-12",
    "birthPlace": "Zagreb"
  }
}
```

`201` with a `Location` header and the full family:

```json
{
  "id": "1abd4a37-18e5-4475-91d3-a6ffa5b09477",
  "name": "The Novaks",
  "description": "From Zagreb",
  "memberCount": 1,
  "generationCount": 1,
  "createdAt": "2026-12-09T14:21:45.312Z",
  "updatedAt": "2026-12-09T14:21:45.312Z",
  "members": [
    {
      "id": "57f540c0-7de3-4441-a13b-25946865b870",
      "familyId": "1abd4a37-18e5-4475-91d3-a6ffa5b09477",
      "firstName": "Anton",
      "lastName": "Novak",
      "maidenName": null,
      "gender": "MALE",
      "birthDate": "1950-03-12",
      "birthYear": null,
      "birthPlace": "Zagreb",
      "deathDate": null,
      "deathYear": null,
      "deathPlace": null,
      "isLiving": true,
      "notes": null,
      "isFounder": true,
      "isPlaceholder": false,
      "createdAt": "2026-12-09T14:21:45.312Z",
      "updatedAt": "2026-12-09T14:21:45.312Z",
      "generation": 1
    }
  ],
  "relationships": []
}
```

`GET /families` returns the same summary fields (`id`, `name`, `description`, `memberCount`, `createdAt`, `updatedAt`) without `members` and `relationships`.

**Update a family:** `PUT /families/:id` with `{ "name": "...", "description": "..." }` (at least one field). Returns the summary.

### Members

| Method   | Path                              | Description                                   | Success |
| -------- | --------------------------------- | --------------------------------------------- | ------- |
| `POST`   | `/families/:id/members`           | Add a member, optionally related to another   | `201`   |
| `GET`    | `/families/:id/members`           | Search and filter members                     | `200`   |
| `GET`    | `/families/:id/members/:memberId` | Member with all their relatives               | `200`   |
| `PUT`    | `/families/:id/members/:memberId` | Update a member                               | `200`   |
| `DELETE` | `/families/:id/members/:memberId` | Delete a member and their relationships       | `204`   |

**Add a member.** The body holds the member fields from the [data model](#data-model) plus an optional `relation` that links the new member to an existing one (`toMemberId`):

| `relation.type` | Extra fields                                                  | Result                                                                                                                                           |
| --------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `child`         | `otherParentId?`, `parentalType?`                             | The new member is a child of `toMemberId` (and of `otherParentId`, usually their partner).                                                       |
| `parent`        | `parentalType?`, `partnerWithOtherParent?`                    | The new member is a parent of `toMemberId`. With `partnerWithOtherParent` they also become partners (`PARTNERED`) of the child's one existing parent. |
| `spouse`        | `partnerStatus?`, `startDate?`, `endDate?`                    | A partnership between the new member and `toMemberId`.                                                                                           |
| `sibling`       | none                                                          | The new member gets the biological and adoptive parents of `toMemberId`. If there are none, an **Unknown** placeholder parent is created for both. |

```http
POST /api/families/:id/members
```

```json
{
  "firstName": "Ivan",
  "gender": "MALE",
  "birthDate": "1980-01-01",
  "relation": { "type": "child", "toMemberId": "<anton-id>", "otherParentId": "<marija-id>" }
}
```

`201` with a `Location` header:

```json
{
  "member": { "id": "…", "firstName": "Ivan", "…": "…" },
  "relationships": [
    { "type": "PARENT_CHILD", "fromId": "<anton-id>", "toId": "<ivan-id>", "parentalType": "BIOLOGICAL", "…": "…" },
    { "type": "PARENT_CHILD", "fromId": "<marija-id>", "toId": "<ivan-id>", "parentalType": "BIOLOGICAL", "…": "…" }
  ],
  "placeholderMembers": []
}
```

The whole request is atomic: if a rule is broken (`409`, `404`, ...) nothing is created. Members from another family can never be referenced (`404`).

**Search and filter.** `GET /families/:id/members` takes these optional query parameters; all of them must match:

| Parameter    | Example                    | Matches                                                                                                    |
| ------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `q`          | `q=jose garcia`            | Free text. Every word must match first, last or maiden name, birth or death place, notes or a birth/death year. Case and accents are ignored. Name matches are listed first. |
| `generation` | `generation=1,2` or `generation=1&generation=2` | Members of those generations.                                                          |
| `gender`     | `gender=FEMALE`            | `MALE`, `FEMALE`, `OTHER` or `UNKNOWN`.                                                                    |
| `living`     | `living=false`             | `true` or `false`.                                                                                         |

Without `q` the result is ordered by generation, then name. Each item is a member with its `generation`.

**Member profile.** `GET /families/:id/members/:memberId` returns the member and everyone related to them:

```json
{
  "member": { "id": "…", "firstName": "Me", "generation": 3, "…": "…" },
  "relatives": {
    "parents":   [{ "member": { "…": "…" }, "relationship": { "type": "PARENT_CHILD", "parentalType": "BIOLOGICAL", "…": "…" } }],
    "children":  [{ "member": { "…": "…" }, "relationship": { "…": "…" } }],
    "partners":  [{ "member": { "…": "…" }, "relationship": { "type": "PARTNERSHIP", "partnerStatus": "MARRIED", "…": "…" } }],
    "siblings":  [{ "member": { "…": "…" }, "half": false }],
    "grandparents": [], "grandchildren": [], "auntsUncles": [], "niecesNephews": [], "cousins": []
  }
}
```

`parents`, `children` and `partners` include the relationship, so a link can be changed or removed with the [relationship endpoints](#relationships).

**Update a member.** `PUT /families/:id/members/:memberId` with any of the member fields (at least one):

```json
{ "lastName": "Horvat", "deathDate": "2020-01-02", "notes": null }
```

Adding a `deathDate` or `deathYear` marks the member as no longer living. Editing a placeholder ("Unknown") parent turns it into a regular member.

When only the year is known, send `{ "birthYear": 1950 }`. That replaces a stored `birthDate`, and sending a `birthDate` replaces a stored `birthYear`.

**Delete a member.** Their relationships are removed with them. Placeholder parents that no longer connect anybody are cleaned up. Other members are never deleted, and deleting the founder is allowed.

### Relationships

Use these to link people that already exist, to edit the details of a link, or to remove one. (Creating a new person together with a link is done through [Add a member](#members).)

| Method   | Path                                           | Description                                    | Success |
| -------- | ---------------------------------------------- | ---------------------------------------------- | ------- |
| `POST`   | `/families/:id/relationships`                  | Link two existing members                      | `201`   |
| `PUT`    | `/families/:id/relationships/:relationshipId`  | Change the details of a relationship           | `200`   |
| `DELETE` | `/families/:id/relationships/:relationshipId`  | Remove a relationship (members stay)           | `204`   |

**Parent and child**

```json
{ "type": "PARENT_CHILD", "parentId": "<id>", "childId": "<id>", "parentalType": "ADOPTIVE" }
```

**Partners**

```json
{
  "type": "PARTNERSHIP",
  "memberAId": "<id>",
  "memberBId": "<id>",
  "partnerStatus": "DIVORCED",
  "startDate": "1990-05-01",
  "endDate": "1999-01-01"
}
```

The order of `memberAId` and `memberBId` does not matter.

**Update.** Only the details can change (to change who is linked, delete the relationship and create a new one):

- `PARENT_CHILD`: `parentalType`
- `PARTNERSHIP`: `partnerStatus`, `startDate`, `endDate` (`null` clears a date)

Fields that do not belong to the relationship's type are rejected with `400`.

### Export

`GET /families/:id/export?format=json|gedcom`

| `format`           | Content                                                                                                       | Filename                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `json` _(default)_ | A complete backup: family, all members and all relationships with their ids (`"format": "familytree-export"`, `"version": 1`). | `<family-name>-<date>.json`    |
| `gedcom`           | GEDCOM 5.5.1, UTF-8, for other genealogy software.                                                            | `<family-name>-<date>.ged`     |

Both are served as attachments. The filename is derived from the family name using only `a-z`, `0-9` and `-`.

GEDCOM notes: partnerships become `FAM` records with marriage/divorce events; children join the family of their parents; adoptive and foster links carry `PEDI`; same-sex and unknown-gender couples are written as husband/wife in a fixed order, as GEDCOM 5.5.1 has no other option. **Step-parent links have no GEDCOM equivalent and are left out.** Notes are written with `CONT`/`CONC`.

**PDF** diagrams are drawn in the browser from the tree you are looking at, so `format=pdf` answers `400` with an explanation.

## Rules and limits

| Rule                                                                                         | Violation                |
| -------------------------------------------------------------------------------------------- | ------------------------ |
| A member has at most **2 biological** parents (adoptive, step and foster parents are unlimited). | `409`                    |
| Nobody can be their own ancestor (no cycles in the parent links).                            | `409`                    |
| The same parent link or partnership cannot exist twice (partners count in either order).     | `409`                    |
| A parent cannot also be the partner of their own child.                                      | `409`                    |
| A member cannot be their own parent or partner.                                              | `400`                    |
| An end date cannot be before the start date.                                                 | `400`                    |
| A death date cannot be before the birth date, and a living member has no death date.         | `400`                    |
| Both members of a relationship must belong to the family in the URL.                         | `404`                    |

The database enforces the structural rules too (CHECK constraints), so they hold even if the data is touched outside the API.

Adding and deleting members and changing relationships are serialised per family, so two requests arriving at the same time cannot slip past each other's validation.

## Example session

Needs `curl` and [`jq`](https://jqlang.github.io/jq/). Adjust the port to match your `.env`.

```bash
API=http://localhost:3000/api
json='content-type: application/json'

# Create a family; keep the ids
FAMILY=$(curl -s -X POST $API/families -H "$json" \
  -d '{"name":"The Novaks","foundingMember":{"firstName":"Anton","lastName":"Novak","gender":"MALE"}}')
FAMILY_ID=$(echo "$FAMILY" | jq -r .id)
ANTON=$(echo "$FAMILY" | jq -r '.members[0].id')

# Add a wife, then a child of both
MARIJA=$(curl -s -X POST $API/families/$FAMILY_ID/members -H "$json" \
  -d "{\"firstName\":\"Marija\",\"gender\":\"FEMALE\",\"relation\":{\"type\":\"spouse\",\"toMemberId\":\"$ANTON\"}}" | jq -r .member.id)
IVAN=$(curl -s -X POST $API/families/$FAMILY_ID/members -H "$json" \
  -d "{\"firstName\":\"Ivan\",\"relation\":{\"type\":\"child\",\"toMemberId\":\"$ANTON\",\"otherParentId\":\"$MARIJA\"}}" | jq -r .member.id)

# Add a sibling (shares both parents), then look at the family
curl -s -X POST $API/families/$FAMILY_ID/members -H "$json" \
  -d "{\"firstName\":\"Sara\",\"relation\":{\"type\":\"sibling\",\"toMemberId\":\"$IVAN\"}}" > /dev/null
curl -s $API/families/$FAMILY_ID | jq '.members[] | {firstName, generation}'

# Search, profile, export
curl -s "$API/families/$FAMILY_ID/members?q=novak&generation=1"
curl -s $API/families/$FAMILY_ID/members/$IVAN | jq '.relatives.siblings'
curl -s -OJ "$API/families/$FAMILY_ID/export?format=gedcom"
```
