// Security Rules TDD Verification Specification for ANIVORA
// Validates the "Dirty Dozen" adversarial payloads against DRAFT_firestore.rules / firestore.rules

export const DIRTY_DOZEN_CASES = [
  { name: 'Self-role escalation on user create', path: '/users/u1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Self-planTier upgrade on user update', path: '/users/u1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user PII read on private account', path: '/users/u2/private/account', op: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow update ghost field injection', path: '/users/u1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email admin spoof', path: '/reports/r1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Author UID spoofing on community post', path: '/communityPosts/p1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Non-author post content hijack', path: '/communityPosts/p1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Regular user closing moderation report', path: '/reports/r1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Reopening terminal ENDED watch party', path: '/watchParties/wp1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized/invalid ID path poisoning', path: '/communityPosts/bad!id', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Unbounded itemKeys array > 50 items', path: '/users/u1/collections/c1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin auditLog write', path: '/auditLogs/a1', op: 'create', expected: 'PERMISSION_DENIED' },
];
