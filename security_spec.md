# Security Specification — TStream WATCH Firestore Rules

## 1. Data Invariants
1. All documents are denied by default via `match /{document=**} { allow read, write: if false; }`.
2. Users can only read, create, update, or delete their own `/users/{userId}` document and `/users/{userId}/watchlist/{itemKey}` subcollection when authenticated with a verified email (`request.auth.token.email_verified == true`).
3. No user can list `/users` (prevents user enumeration).
4. A watchlist item (`/users/{userId}/watchlist/{itemKey}`) requires the parent `/users/{userId}` document to exist (`exists(...)`), `ownerId == userId == request.auth.uid`, a deterministic `itemKey` matching `^(movie|tv)_[0-9]+$`, valid TMDB/local paths, bounded string lengths, and server-enforced timestamps (`request.time`).
5. No PII (`email`, `phone`, `address`) is stored in `/users/{userId}`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: `request.auth == null` reading or writing `/users/u1/watchlist/movie_10`.
2. **Unverified email write**: `request.auth.uid == 'u1'` with `email_verified: false` creating `/users/u1`.
3. **Cross-user read (`get`/`list`)**: `u2` reading `/users/u1/watchlist/movie_10` or listing `/users/u1/watchlist`.
4. **Cross-user write / UID spoofing**: `u2` writing `/users/u1/watchlist/movie_10` with `ownerId: 'u2'` or `ownerId: 'u1'`.
5. **User enumeration**: `u1` querying `list` on `/users`.
6. **Shadow / Ghost field injection**: `u1` creating `/users/u1` with extra `{ isAdmin: true }` or `/users/u1/watchlist/movie_10` with `{ role: 'admin' }`.
7. **Orphaned subcollection write**: `u1` writing `/users/u1/watchlist/movie_10` before `/users/u1` exists.
8. **ID Poisoning**: Document ID `itemKey` with invalid characters (`../bad`, >128 chars, or not matching `^(movie|tv)_[0-9]+$`).
9. **Immutable field tampering on update**: Updating `ownerId`, `tmdbId`, `mediaType`, or `createdAt` on an existing watchlist item.
10. **Client-forged timestamps**: Creating or updating with a past/future timestamp (`createdAt != request.time` or `updatedAt != request.time`).
11. **URL / XSS injection in poster/href**: Setting `poster: "javascript:alert(1)"` or `href: "https://evil.example/phish"`.
12. **Resource exhaustion / oversized string**: Setting `title` > 200 chars or `displayName` > 120 chars.
