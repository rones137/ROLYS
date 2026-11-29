# Eggs After Dark — Project Status

## Architecture assessment
Rojo Shared/Server/Client preserved. CombatLight removed. Persistence via DataService (DataStore + Studio memory fallback). Server validates money, steal, hatch, upgrades, rebirth, quests, daily.

## Completed
### Phase 1 — Foundation
- DataService autosave / load merge / never wipe cloud on failed load
- PlayerService cash/XP/level/achievements/titles
- Egg slot tracking (free slot index)
- Death while carrying returns egg
- Sell/buy distance checks
- Economy caps + day-only growth

### Phase 2 — World
- Night Market: plaza, statue, arches, shop, black market, museum, rebirth shrine, event arena
- 8 detailed nests with fences, signs, spawns, security mounts
- Future lighting + bloom + atmosphere + fireflies

### Phase 3 — Core
- EggModelFactory (shaped eggs, patterns, mutations)
- Mutations catalog (Normal→Prismatic)
- 30+ Creatures catalog
- HatchService with FX + discoveries + announcements
- Passive income from eggs + creatures

### Phase 4 — Night
- Steal/carry/deposit/streaks
- Frying Pan combat (replaces proximity bust)
- Visible steal beacon
- Defenses: Wooden Lock, Laser Grid, Guard Chicken, Capacity, Income
- Lockdown button
- Night events (Blood Moon, Fog, Golden Hour, Egg Rain, etc.)

### Phase 5 — Progression
- Collection index + milestones
- Daily/weekly quests
- Daily login streak
- Rebirth (Go Underground)
- Achievements

### Phase 6 — Social
- Announcements / titles
- OrderedDataStore leaderboards (Cash, Stolen, Level, Rebirths, Discoveries)

### Phase 7 — Polish
- Mobile nav HUD (toggle panels, not permanent shop)
- Hatch/phase/combat FX
- SoundController hooks (no invented asset IDs)
- Tutorial steps + skip

### Phase 8 — Future stubs
- MonetizationConfig disabled
- docs/FUTURE_TRADING.md
- docs/BRANDING.md

## Bugs fixed
- Slot overlap after steal
- Egg wipe on leave without save
- Death re-attach stolen egg
- Friend proximity bust
- HUD sell from anywhere
- Permanent mobile shop blocker

## Testing
- `rojo build` / sourcemap on agent
- Studio Play / 2-player heists: **owner must verify locally**
- DataStore in Studio needs Enable Studio Access to API Services

## Launch
1. Sync/pull branch `cursor/eggs-after-dark-neon-heist-d728`
2. `cd eggs-after-dark && rokit install && rojo serve`
3. Studio Rojo Connect → Play  
   Or open rebuilt `EggsAfterDark.rbxlx`
