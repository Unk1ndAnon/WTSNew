// Adversarial "Dirty Dozen" rule test specification for TStream WATCH.
// Each case verifies the exact boolean constraints enforced by firestore.rules.

export const DIRTY_DOZEN_CASES = [
  { name: '01_unauthenticated_write', auth: null, path: '/users/u1', op: 'create' },
  { name: '02_unverified_email_write', auth: { uid: 'u1', email_verified: false }, path: '/users/u1', op: 'create' },
  { name: '03_cross_user_watchlist_read', auth: { uid: 'u2', email_verified: true }, path: '/users/u1/watchlist/movie_550', op: 'get' },
  { name: '04_cross_user_watchlist_write', auth: { uid: 'u2', email_verified: true }, path: '/users/u1/watchlist/movie_550', op: 'create' },
  { name: '05_users_collection_list_blocked', auth: { uid: 'u1', email_verified: true }, path: '/users', op: 'list' },
  { name: '06_shadow_field_isAdmin_rejected', auth: { uid: 'u1', email_verified: true }, path: '/users/u1', op: 'create', data: { uid: 'u1', displayName: 'A', photoURL: '', isAdmin: true } },
  { name: '07_orphaned_watchlist_without_parent', auth: { uid: 'u1', email_verified: true }, path: '/users/u1/watchlist/movie_550', op: 'create', parentExists: false },
  { name: '08_invalid_itemKey_poisoning', auth: { uid: 'u1', email_verified: true }, path: '/users/u1/watchlist/invalid_key_!@#', op: 'create' },
  { name: '09_immutable_tmdbId_update_rejected', auth: { uid: 'u1', email_verified: true }, path: '/users/u1/watchlist/movie_550', op: 'update', changedFields: ['tmdbId', 'updatedAt'] },
  { name: '10_client_forged_timestamp_rejected', auth: { uid: 'u1', email_verified: true }, path: '/users/u1/watchlist/movie_550', op: 'create', forgedTime: true },
  { name: '11_javascript_href_injection_rejected', auth: { uid: 'u1', email_verified: true }, path: '/users/u1/watchlist/movie_550', op: 'create', data: { href: 'javascript:alert(1)' } },
  { name: '12_oversized_title_rejected', auth: { uid: 'u1', email_verified: true }, path: '/users/u1/watchlist/movie_550', op: 'create', data: { title: 'A'.repeat(205) } },
];
