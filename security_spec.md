# Security Specification & Threat Model — Gestor Rapibarbe

## 1. Architecture & Relationship Mapping
- **Master Source of Truth:** `/users/{userId}` (single-owner workspace anchored to Firebase Auth UID + verified email `request.auth.token.email_verified == true`).
- **Child Collections (Strict Owner Isolation):**
  - `/users/{userId}/meta/{metaId}` (sync revision & media index)
  - `/users/{userId}/clients/{clientId}` (customer PII: phone, address, debt)
  - `/users/{userId}/movs/{movId}` (credit/cash sales, payments, invoice payments)
  - `/users/{userId}/inv/{invId}` (inventory items & combos)
  - `/users/{userId}/orders/{orderId}` (customer orders & status)
  - `/users/{userId}/tasks/{taskId}` (agenda tasks)
  - `/users/{userId}/invoices/{invoiceId}` (supplier invoices)
  - `/users/{userId}/trash/{trashId}` (24h soft-delete snapshots)
  - `/users/{userId}/media/{mediaId}` (compressed photos/attachments)
- **Probe Path:** `/test/{docId}` (`get`-only for signed-in startup connectivity checks).

## 2. Core Data Invariants
1. **Identity & Verification:** No unauthenticated or unverified (`email_verified == false`) account may read or write any workspace document. Every document carries `ownerId == request.auth.uid`, immutable after creation.
2. **Master Gate:** No subcollection document under `/users/{userId}` can be read (`get`), created, updated, or deleted unless `/users/{userId}` exists (`exists(...)`), and `list` queries strictly enforce `resource.data.ownerId == request.auth.uid` without issuing `get()`/`exists()` inside `allow list`.
3. **PII Isolation:** Client phone numbers (`telefono`), addresses (`direccion`), and balances are stored strictly inside `/users/{userId}/clients/{clientId}` and never exposed to other users or public queries.
4. **Strict Keys & Schema Boundaries:** Every create and update invokes `isValid[Entity](incoming())`, rejecting unknown ("shadow") fields, unbounded strings, unbounded arrays (`items <= 200`, `components <= 100`, `tags <= 20`, `images <= 15`), or invalid enum values.
5. **Temporal Integrity & Immutability:** `fsCreatedAt == request.time` on `create` and remains immutable (`incoming().fsCreatedAt == existing().fsCreatedAt`) on `update`; `fsUpdatedAt == request.time` on every write.
6. **Path Hardening:** Single-document rules validate `^[a-zA-Z0-9_\-]+$` and `<= 128` characters via `isValidId()`.
7. **Action-Scoped Updates:** Every `allow update` branches into explicit business actions using `incoming().diff(existing()).affectedKeys().hasOnly([...])`; `trash` snapshots are write-once immutable (`allow update: if false`).

## 3. The "Dirty Dozen" Adversarial Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Shadow Field Injection (Create Client):** Adding `"isAdmin": true` or `"extraShadow": 1` to `/users/{uid}/clients/CLI-1`.
2. **Identity Spoofing (Owner Hijack):** Creating `/users/{uid}/clients/CLI-2` with `"ownerId": "attacker_uid"`.
3. **Unverified Email Bypass:** Authenticated token with `email_verified: false` attempting `create` on `/users/{uid}/movs/MOV-1`.
4. **Cross-Tenant PII Read (`get`):** User B (`uidB`) reading `/users/{uidA}/clients/CLI-1`.
5. **Blanket List Query Scraping:** Querying `/users/{uidA}/clients` without `where('ownerId', '==', uidA)` or from another account `uidB`.
6. **Path Variable Poisoning:** Writing `/users/{uid}/inv/../../escape_or_1kb_junk...` (>128 chars or invalid chars).
7. **Timestamp Forgery:** Creating `/users/{uid}/tasks/TSK-1` with client-supplied `fsCreatedAt` instead of `request.time`.
8. **Immortal Field Mutation:** Updating `/users/{uid}/clients/CLI-1` attempting to mutate `fsCreatedAt` or `ownerId`.
9. **Type / Boundary Poisoning on Whitelisted Key:** Updating `Movement.monto` to a string `"99999"` or `Movement.detalle` to a 5,000-char string (>2000 limit).
10. **Array Exhaustion ("Denial of Wallet"):** Creating a `Task` with `tags` array of 25 strings (>20 limit) or wrong element type `[123]`.
11. **Trash Snapshot Tampering:** Calling `update` on `/users/{uid}/trash/TRASH-1` to extend `expiresAt` or alter `data`.
12. **Orphan Subcollection Write:** Attempting to create `/users/{uid}/clients/CLI-ORPHAN` before `/users/{uid}` workspace root exists.
