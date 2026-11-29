# Egg City — Current Layout Inventory

Use this as the checklist for your map. Coords are **world X, Y, Z** in studs.

**Axes (Roblox):**
- `(0, 0, 0)` = plaza center
- **+X = East**, **-X = West**
- **+Z = South**, **-Z = North**
- **+Y = up**

When you send a map back, pick **one slot per component** (name + X/Z, optional size). I will move code to match and stop stacking duplicates.

---

## A. Core plaza (center)

| Component | Name in code | Approx position (X, Z) | Notes |
|-----------|--------------|------------------------|-------|
| Central plaza floor | `CentralPlaza` | `0, 0` | ~72–100 stud radius |
| Fountain / floating egg | `FountainBasin`, `FloatingEgg` | `0, 0` | Height Y≈14 |
| Giant egg statue | `GiantEggStatue` | `42, -42` | NE of center |
| Clock tower | `ClockTower` | `-50, -50` | NW |
| Leaderboard board | `LeaderboardBoard` | `50, -50` | NE |
| Event countdown | `EventCountdown` | `-50, 50` | SW |
| Announcement board | `AnnouncementBoard` | `50, 50` | SE (WorldBuilder) |
| Wish pad | `WishPad` | `0, 18` | On fountain edge |
| City spawn (gate) | `CitySpawn` | `0, 130`–`145` | South arrival |
| Southern gate | `SouthernGate` | `0, 175` | Towers ±22 X |

---

## B. Four main buildings (cardinal)

| Building | Folder / model | Building center (X, Z) | Interact pad (X, Z) | Prompt |
|----------|----------------|------------------------|---------------------|--------|
| **Egg Emporium (Shop)** | `EggEmporium` | `0, -115` **North** | `ShopPad` `0, -85` | `OpenShopPrompt` |
| **Mutation Lab** | `MutationLab` | `115, 0` **East** | `MutationPad` `85, 0` | `OpenLabPrompt` |
| **Collection Museum** | `CollectionMuseum` | `-115, 0` **West** | `MuseumPad` `-85, 0` | `OpenMuseumPrompt` |
| **Night Market** | `NightMarket` | `0, 115` **South** | `BlackMarketPad` `0, 85` | `OpenBlackMarketPrompt` (night) |

Building footprints are roughly **60×50 to 70×60** studs — they sit close to the plaza ring and can clash with plaza props / signs.

---

## C. Economy / rebirth pads

| Component | Name | Position (X, Z) | Prompt |
|-----------|------|-----------------|--------|
| Sell pad | `SellPad` | `40, 40` | `SellPrompt` |
| Rebirth shrine base | `ShrineBase` | `0, 160` | — |
| Rebirth portal | `RebirthPortal` | `0, 160` (Y≈10) | — |
| Rebirth pad | `RebirthPad` | `0, 152` | `OpenRebirthPrompt` |
| Golden egg spot | `GoldenEggSpot` | `0, 0` | (plaza center attribute) |

---

## D. Player nests (8 plots)

Radius ≈ **235** from plaza. Each plot has `NestPad`, house (back of plot), `PlotSpawn`, `OwnerSign`, `Eggs` / `Creatures` folders.

| Plot | Nest center (X, Z) |
|------|--------------------|
| Plot1 | `0, -235` |
| Plot2 | `166, -166` |
| Plot3 | `235, 0` |
| Plot4 | `166, 166` |
| Plot5 | `0, 235` |
| Plot6 | `-166, 166` |
| Plot7 | `-235, 0` |
| Plot8 | `-166, -166` |

Plot yard size ≈ **100×110** — these are far out and usually clear of downtown.

---

## E. Outer districts

| District | Folder | Center (X, Z) | Size vibe |
|----------|--------|---------------|-----------|
| Emerald Gardens (forest) | `EmeraldGardens` | `-300, -220` | ~180×180 |
| Harbor | `Harbor` | `300, 230` | docks / pier |
| Crystal Caverns | `CrystalCaverns` | `270, -250` | caves |
| Event Arena | `EventArena` | `-225, 220` | amphitheater |
| Sky Nest (floating) | `SkyNest` | `0, -330` (Y≈80+) | island in the sky |
| Sky launch pad | `SkyLaunchPad` | `0, -280` | ground teleporter |
| Black Market alley | `BlackMarket` | `140, 30` | underground-ish alley east |

---

## F. Sewers (underground, Y ≈ -14)

| Piece | Name | Position |
|-------|------|----------|
| Main tunnels | `Sewers` | under plaza / south |
| Entrance @ Night Market | `SewerEntrance_NightMarket` | `15, 130` |
| Entrance @ Museum | `SewerEntrance_Museum` | `-130, 15` |
| Entrance outer south | `SewerEntrance_Outer` | `0, 200` |
| Entrance @ Black Market | `SewerEntrance_BlackMarket` | `145, 40` |

---

## G. Attractions / extras (many sit ON the plaza — overlap risk)

| Attraction | Name | Position (X, Z) |
|------------|------|-----------------|
| Quest board | `QuestBoard` | `-40, 40` |
| Wanted board | `WantedBoard` | `55, 55` |
| Heist scoreboard | `HeistScoreboard` | `-55, 55` |
| City radio | `CityRadio` | `30, -30` |
| Moonbeam + pad | `Moonbeam` / `MoonbeamPad` | `-30, 30` |
| Arcade cabinet | `ArcadeCabinet` | `70, -20` |
| Dance floor | `DanceFloor` | `90, -50` |
| Egg lottery | `EggLottery` | `-70, -25` |
| Streak shrine | `StreakShrine` | `0, -70` |
| Fishing spot | `FishingSpot` | `250, 300` |
| Neon district alleys | `NeonDistrict` | ~`95..130, -30..40` |
| Direction signs | various | ±70 near plaza + district edges |

### District hop pads (teleports)

| Pad | Pad position | Dest |
|-----|--------------|------|
| Hop_Plaza | `25, 25` | plaza `0, 0` |
| Hop_Harbor | `160, 120` | `300, 230` |
| Hop_Forest | `-160, -120` | `-300, -220` |
| Hop_Arena | `-120, 140` | `-225, 220` |
| Hop_Caverns | `160, -140` | `270, -250` |
| Hop_Sky | `0, -200` | Sky Nest `0, -330` |

---

## H. Secrets / hidden eggs

| Secret | Position |
|--------|----------|
| Dev room / hidden egg | `-150, -30` |
| Rooftop hidden egg (Emporium roof) | `0, -115` Y≈28 |
| Abandoned nest | `-320, -200` |
| Secret alley | `40, 100` |
| Dragon cave (Sky Nest) | near Sky Nest |
| Sewer golden chest | under `40, 40` |

---

## I. Why things overlap today

1. **Plaza is overcrowded** — fountain egg + wish pad + golden spot + streak shrine + radio + boards + hop pad all fight for the center.
2. **Main buildings sit at ±115** while plaza ring goes out to ~76 — doors/pads collide with arches, signs, neon alleys.
3. **WorldBoot** (fallback) uses a *second* layout (shop at `0,-55`, lab at `-70,-70`, etc.). Full `WorldBuilder` replaces it on success, but if both concepts mix in your head, positions disagree.
4. **Duplicate interactables** — shop prompts on `ShopPad` *and* inside Emporium buy stations; museum/lab pads near large shells.

---

## J. What I need from your map

For each slot, send something like:

```
Shop / Egg Emporium     X=___  Z=___  size≈___
Shop pad                X=___  Z=___
Mutation Lab            X=___  Z=___
Museum                  X=___  Z=___
Night Market            X=___  Z=___
Sell pad                X=___  Z=___
Rebirth                 X=___  Z=___
Spawn / Gate            X=___  Z=___
Nest 1..8               X=___  Z=___
(optional districts)    ...
KEEP / MOVE / DELETE for each attraction
```

ASCII, sketch photo, or spreadsheet all work. Once you lock positions, I’ll relocate everything to that grid and remove duplicates.
