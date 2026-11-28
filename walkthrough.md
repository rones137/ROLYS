# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Watch Party Access Control | `server.ts` | 1058 | WebSocket `join` and `sync_state` trusted client-supplied `uid` and `isHost` without checking a signed session token or room ownership. | High | Fixed | Required a valid Firebase ID token verified with `adminAuth.verifyIdToken` (`server.ts:1069`), looked up the authoritative `hostUid` from Firestore (`server.ts:170`, `1080`), enforced per-socket rate limiting, and restricted `sync_state` to the verified room host. |
| Image Proxy SVG Script Risk | `server.ts` | 424 | `/api/media/asset` and `/api/providers/manga/image` checked for generic `image/*` content types, which allowed `image/svg+xml` responses that can carry active scripts if opened directly. | High | Fixed | Restricted both endpoints to an explicit raster MIME allowlist (`ALLOWED_IMAGE_MIME_TYPES` at `server.ts:141`, enforced at `424` and `471`) and added `Content-Security-Policy: sandbox; default-src 'none'` (`server.ts:440`, `487`) alongside `X-Content-Type-Options: nosniff`. |
| Payment Redirect Origin Trust | `server.ts` | 150 | Checkout and billing portal endpoints built redirect return URLs directly from the incoming `Host` header, allowing spoofed host redirects. | Medium | Fixed | Added `resolveSafeOrigin` (`server.ts:150`) to accept `APP_URL`, trusted `*.run.app` hosts, or local loopback hosts and applied it to checkout and portal sessions (`server.ts:613`, `636`). |
| PayPal Webhook Verification | `src/server/payments.ts` | 946 | PayPal webhook events lacked live cryptographic verification against PayPal's signature verification API and relied on missing header/signature checks. | High | Fixed | Implemented async PayPal OAuth2 verification against `/v1/notifications/verify-webhook-signature` (`src/server/payments.ts:946-1035`) with required header validation, async route awaiting (`server.ts:666`), duplicate-event idempotency checks, and currency/amount preservation (`src/server/payments.ts:1065`). |
| Reverse-Proxy Rate Limiting & IP Spoofing | `server.ts` | 112 | Express `trust proxy` was disabled and rate-limit buckets keyed on concrete request paths, risking shared proxy limits and unbounded memory growth on high-cardinality paths. | Medium | Fixed | Enabled `app.set('trust proxy', 1)` (`server.ts:198`), keyed rate-limit buckets by route pattern plus verified UID or IP (`server.ts:112-139`), and added stale bucket pruning. |
| Kids Safe Filtering Gap | `src/server/anilist.ts` | 217 | Kids-mode discovery excluded `Horror` and `Ecchi` but still allowed `Psychological` titles and let AI prompt genre extraction pass restricted genres into queries. | Medium | Fixed | Updated discovery and search filters (`src/server/anilist.ts:217`, `321`, `460`, `781`, `882`) and AI Companion prompt extraction (`src/server/aiCompanion.ts:279`, `357`) to block `Horror`, `Ecchi`, and `Psychological` whenever `kidsSafe` is enabled. |

> **Dependency Check Note (`bun audit`)**: Running `bun audit` reported two advisories on transitive `@grpc/grpc-js@1.9.16` pulled in via `firebase@13.4.0 > @firebase/firestore-compat > @firebase/firestore` (Node-only compat transport not bundled into or executed by the browser client). `firebase` is already on the current v13 line; keeping an eye on upstream Firebase SDK patch releases is recommended as routine maintenance.

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Provider Secrets | `server.ts`, `src/server/payments.ts`, `src/server/aiCompanion.ts` | Gemini, Stripe, PayPal, and Paystack secrets are read strictly from `process.env` on the server and never sent in client bundles or public endpoints. |
| Admin Route Authorization | `server.ts` | Every `/api/admin/*` route verifies a Firebase ID token and checks verified primary admin email or Firestore admin/moderator role before returning data or mutating state. |
| Image Proxy Host Allowlist | `server.ts` | `/api/media/asset` and `/api/providers/manga/image` reject non-HTTPS URLs, localhost/private IPs, and any host outside the curated CDN allowlists. |
| Firestore Access Control | `firestore.rules` | Default-deny root rule, strict field-level validators, owner-scoped private data, and server/admin-only billing record writes (`subscriptions`, `transactions`, `invoices`). |
| Outbound Request Resilience | `src/server/providers.ts`, `src/server/anilist.ts`, `src/server/payments.ts` | All outbound HTTP calls enforce explicit `AbortSignal.timeout(...)` deadlines and bounded in-memory cache eviction to prevent hang or memory-exhaustion issues. |

---

## PoC Verification

### Unauthenticated Watch Party Host Spoofing
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing WebSocket Authentication & Host Authorization |
| Impact | High |
| Affected File | `server.ts:1058` |
| Test Scenario | Send `{ "type": "join", "roomId": "wp-test", "uid": "spoof", "isHost": true }` over `ws://127.0.0.1:3000/ws/watch-party` without a Firebase ID token. |

#### How It Was Fixed
The WebSocket server requires a non-empty Firebase ID token in `join`, verifies it server-side with `adminAuth.verifyIdToken`, derives `uid` from the verified token claims, looks up `hostUid` from Firestore (`watchParties/{roomId}`), and only authorizes `sync_state` broadcasts when the verified participant matches the authoritative room host.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload arrives at `wss.on('connection')` message handler (`server.ts:1045`) | Parsed safely within 16 KB `maxPayload` cap |
| 2 | Handler inspects `data.token` and `data.roomId` (`server.ts:1059-1065`) | Empty `token` detected immediately |
| 3 | Sends `{"type":"error","message":"Valid authentication token and roomId required."}` and closes socket with code `4001` (`Unauthorized`) | **Handled Safely** (verified live against `ws://127.0.0.1:3000/ws/watch-party`) |

#### Conclusion
**Fix Verified** - Unauthenticated clients and forged `uid`/`isHost` claims can no longer join or control Watch Party playback state.

---

### Media Asset Proxy Host Restriction & SVG Blocking
#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted Image URL Fetching & Scriptable SVG MIME Handling |
| Impact | High |
| Affected File | `server.ts:424` |
| Test Scenario | Request `GET /api/media/asset?t=<base64url(https://evil.example.com/x.png)>` and `GET /api/providers/manga/image?url=https://evil.example.com/x.png`. |

#### How It Was Fixed
Outbound image requests validate HTTPS scheme and hostname against strict CDN allowlists before fetching, reject any response whose MIME type is not in `ALLOWED_IMAGE_MIME_TYPES` (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`), and send `Content-Security-Policy: sandbox; default-src 'none'` plus `X-Content-Type-Options: nosniff`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Requests arrive at `/api/media/asset` (`server.ts:399`) and `/api/providers/manga/image` (`server.ts:448`) | Query parameters decoded and URL-parsed |
| 2 | Hostname checked against `isAllowedMediaAssetUrl` / `isAllowedMangaImageUrl` | Non-allowlisted host `evil.example.com` rejected with HTTP `400` |
| 3 | Legitimate cover URL `/api/media/asset?t=...` verified live | Returned HTTP `200`, `image/jpeg`, `Content-Security-Policy: sandbox; default-src 'none'`, `X-Content-Type-Options: nosniff` |

#### Conclusion
**Fix Verified** - Arbitrarily supplied external hosts and scriptable `image/svg+xml` payloads cannot be proxied through ANIVORA image routes.

---

### Unverified Payment Webhook Rejection & Unauthenticated Checkout Block
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Live Webhook Verification & Session Auth Checks |
| Impact | High |
| Affected File | `src/server/payments.ts:760` |
| Test Scenario | Send unsigned `POST` payloads to `/api/payments/webhook/stripe`, `/api/payments/webhook/paypal`, `/api/payments/webhook/paystack`, and an unauthenticated `POST /api/payments/checkout/session`. |

#### How It Was Fixed
Checkout session creation requires a valid Firebase ID token via `requireAuth` (`server.ts:606`). All three webhook handlers enforce provider signature verification (`stripe-signature` HMAC check, `x-paystack-signature` HMAC-SHA512 check, and live PayPal `/v1/notifications/verify-webhook-signature` verification) before applying any transaction or subscription update.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/payments/checkout/session` hits `requireAuth` (`server.ts:60`) | Rejected immediately with HTTP `401` JSON |
| 2 | Unsigned webhooks enter `verifyAndProcessWebhook` (`src/server/payments.ts:760`) via `server.ts:666` | Missing/invalid signatures rejected cleanly |
| 3 | Live `curl`/fetch probes against `/stripe`, `/paypal`, `/paystack` | All three returned HTTP `401` JSON without altering billing state |

#### Conclusion
**Fix Verified** - Billing checkout and webhook fulfillment reject unauthenticated callers and unverified provider events.
