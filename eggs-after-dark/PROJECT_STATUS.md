# Eggs After Dark — Project Status

## Architecture
Rojo Shared/Server/Client. Persistence via DataService. Server validates economy, steal, hatch, upgrades, rebirth, quests.

## Egg City — The Neon Nest (v2.0.0)
Runtime server map via modular builders under `src/server/`:
- `MapUtil` — construction helpers
- `MapIsland` — island, ocean, cliffs, ring roads
- `MapPlaza` — 150-stud plaza, floating egg fountain, boards
- `MapBuildings` — Egg Emporium, Mutation Lab, Collection Museum, Night Market + pads
- `MapPlots` — 8 plots at exact coords with houses, pedestals, incubators
- `MapDistricts` — Emerald Gardens, Harbor, Crystal Caverns, Event Arena
- `MapExtras` — Sky Nest (+ launch pad), Sewers (3 entrances), secrets
- `WorldBuilder` — orchestrates once; root `Workspace.EggsAfterDarkWorld`

### Coordinates
| Location | Position |
|---|---|
| Plaza | 0, 0, 0 |
| Egg Emporium | 0, 0, -115 |
| Mutation Lab | 115, 0, 0 |
| Museum | -115, 0, 0 |
| Night Market | 0, 0, 115 |
| Plots 1–8 | ring ~235 (see MapPlots) |
| Forest | -300, -220 |
| Harbor | 300, 230 |
| Caverns | 270, -250 |
| Sky Nest | 0, 70, -330 |
| Arena | -225, 220 |

### Systems connected
- PlotService → `Plots` / NestPad / PlotSpawn / OwnerSign
- EggService → NestPad slot grid (4×3, 12 base slots)
- ShopPad / prompts → OpenPanel Shop
- MuseumPad → Collection, BlackMarketPad → night shop, Lab/Upgrade → Upgrades
- CycleService → ApplyPhaseLighting (neon, fireflies, BM open)
- EventService → GoldenEggSpot plaza
- HUD giant SHOP button + bottom nav (no distance gate on buy/sell)

## How to view
1. Rojo serve `eggs-after-dark` + Studio plugin Connect → **Play** (map generates on server start)
2. Or open latest `EggsAfterDark.rbxlx` / `PLAY.zip` and Play
3. Edit mode shows empty baseplate — map is runtime-generated

## Incomplete / next
- Dedicated Black Market inventory (shares shop catalog)
- Plot tier visual upgrades driven by upgrade levels
- Sound asset IDs still empty
- Trading / monetization stubs
- Full Studio visual QA pass on target device
