# ANIVORA Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **PII Isolation**: Email addresses, privacy settings, and sub-profile PIN hashes live exclusively under `/users/{uid}/private/account` and `/users/{uid}/profiles/{profileId}` and are readable/writable ONLY by the authenticated verified owner (`request.auth.uid == uid`) or verified Admin.
2. **Zero Self-Assigned Privileges**: Users cannot assign themselves `role` (`MODERATOR`, `ADMIN`, `SUPER_ADMIN`) or paid `planTier` (`PREMIUM`, `PREMIUM_PLUS`, `ANNUAL`) on creation or update. New profiles must initialize with `role == 'USER'` and `planTier == 'FREE'`.
3. **Immutable Ownership & Timestamps**: `uid`, `authorUid`, `hostUid`, `reporterUid`, `followerUid`, and `createdAt` are immutable after document creation. `createdAt == request.time` on create and `updatedAt == request.time` on update.
4. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
5. **Bounded Payloads & Path Hardening**: Every document ID path variable is validated with `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), every string has explicit `.size()` bounds, and every array has `.size() <= MAX` bounds.
6. **Terminal State Locking**: Moderation reports (`status` `'REVIEWED'` or `'DISMISSED'`) and Watch Parties (`status == 'ENDED'`) are locked from non-admin modification once terminal.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Role Escalation**: `create /users/{uid}` with `role: "SUPER_ADMIN"`.
2. **Self-Subscription Activation**: `update /users/{uid}` changing `planTier` from `"FREE"` to `"PREMIUM_PLUS"`.
3. **Cross-User PII Snooping**: `get /users/{otherUid}/private/account` as non-owner non-admin user.
4. **Ghost Field Injection (Shadow Update)**: `update /users/{uid}` with extra undeclared field `isVerifiedBadge: true`.
5. **Unverified Email Spoof**: Write attempt where `request.auth.token.email == "ryan2012emmanuel@gmail.com"` but `email_verified == false`.
6. **Author Spoofing on Community Post**: `create /communityPosts/post1` with `authorUid: "someoneElse"`.
7. **Post Content Hijack**: `update /communityPosts/post1` by non-author trying to alter `body` or `title`.
8. **Report Resolution by Regular User**: `update /reports/rep1` by reporter trying to set `status: "REVIEWED"`.
9. **Terminal Watch Party Reopen**: Non-admin attempting to update `/watchParties/p1` after `status == "ENDED"`.
10. **Oversized ID Poisoning**: `create /communityPosts/<200-char-invalid-id!>` violating `isValidId()`.
11. **Unbounded Array / Payload Exhaustion**: `create /users/{uid}/collections/col1` with `itemKeys` array > 50 items or 10KB string.
12. **Audit Log Tampering**: Regular user attempting `create` or `delete` on `/auditLogs/{logId}`.
