# Trading (Phase 8 — architecture only)

Trading is **not** live. When implemented it must be fully server-authoritative.

## Required flow
1. Invite (server validates both online, not in combat/carry)
2. Accept
3. Both sides offer inventory item IDs (server owns items)
4. Confirm / confirm again
5. Atomic swap inside a single server lock
6. Timeout + cancel + disconnect rollback

## Anti-dupe rules
- Never trust client item lists
- Lock items offered until trade ends
- Reject if either player carries a stolen egg
- Reject if DataStore save failed mid-trade
- Log both userIds + item ids

## Data prep already present
- Profile `Creatures` and `Eggs` are structured for trade payloads
- Remotes registry can add `TradeInvite`, `TradeUpdate`, `TradeConfirm` later
