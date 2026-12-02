/**
 * Security Rules Verification Suite for DueWise ("Dirty Dozen" Adversarial Payloads).
 * Validates all invariants defined in security_spec.md against DRAFT_firestore.rules / firestore.rules.
 */

export interface SecurityTestCase {
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    name: '1. Unauthenticated Product Read',
    operation: 'get',
    path: 'products/prod_1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Cross-User Product Read',
    operation: 'get',
    path: 'products/prod_alice',
    auth: { uid: 'bob_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Unscoped Product List Query',
    operation: 'list',
    path: 'products',
    auth: { uid: 'bob_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Identity Spoofing on Product Create',
    operation: 'create',
    path: 'products/prod_spoof',
    auth: { uid: 'bob_uid', email_verified: true },
    payload: { userId: 'alice_uid', productName: 'Laptop' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Unverified Email Write',
    operation: 'create',
    path: 'products/prod_unverified',
    auth: { uid: 'bob_uid', email_verified: false },
    payload: { userId: 'bob_uid', productName: 'Laptop' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Shadow Ghost Field Injection',
    operation: 'create',
    path: 'products/prod_ghost',
    auth: { uid: 'bob_uid', email_verified: true },
    payload: { userId: 'bob_uid', productName: 'Laptop', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. ID Poisoning',
    operation: 'create',
    path: 'products/bad$id..hack',
    auth: { uid: 'bob_uid', email_verified: true },
    payload: { userId: 'bob_uid', productName: 'Laptop' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Immutable Field Tampering',
    operation: 'update',
    path: 'products/prod_bob',
    auth: { uid: 'bob_uid', email_verified: true },
    payload: { userId: 'alice_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Timestamp Forgery',
    operation: 'create',
    path: 'products/prod_time',
    auth: { uid: 'bob_uid', email_verified: true },
    payload: { userId: 'bob_uid', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Array Bombing',
    operation: 'update',
    path: 'products/prod_bob',
    auth: { uid: 'bob_uid', email_verified: true },
    payload: { warrantyDocumentUrls: Array.from({ length: 50 }, (_, i) => `doc_${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized String Exhaustion',
    operation: 'update',
    path: 'products/prod_bob',
    auth: { uid: 'bob_uid', email_verified: true },
    payload: { notes: 'x'.repeat(10000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. PII Directory Scraping',
    operation: 'list',
    path: 'users',
    auth: { uid: 'bob_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
