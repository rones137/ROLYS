# Egg City — Master Layout (v16 / game v3.3.0)

Official coordinates from the concept map. Source of truth: `src/shared/MasterLayout.luau`.

**Axes:** Plaza `(0,0)` · **+X East** · **-X West** · **+Z South** · **-Z North**

Reference art: `docs/map-reference/` (including isometric board `09-isometric-final.jpg`)

---

## Central hub

| Location | X | Z |
|----------|--:|--:|
| Giant Egg Plaza | 0 | 0 |
| Egg Emporium | 0 | -160 |
| Shop pad | 0 | -125 |
| Mutation Lab | 160 | 0 |
| Lab pad | 125 | 0 |
| Museum | -160 | 0 |
| Museum pad | -125 | 0 |
| Night Market | 0 | 160 |
| Market pad | 0 | 125 |
| Sell pad | 85 | 85 |
| Rebirth shrine | 100 | 200 |
| Rebirth pad | 100 | 180 |
| Spawn | 0 | 240 |
| South Gate | 0 | 280 |

## Attractions (off-plaza slots)

| Attraction | X | Z |
|------------|--:|--:|
| Daily rewards | -80 | -100 |
| Quest board | -100 | 100 |
| Wanted board | -180 | 100 |
| Streak shrine | 100 | -100 |
| Radio | -180 | -100 |
| Lottery | 180 | -100 |
| Arcade | 180 | 100 |
| Wish fountain | -100 | -180 |
| Moonbeam | 100 | -180 |
| Hop station | 180 | 180 |
| Black Market | 250 | 100 |

## Nests (outer ring)

| Nest | X | Z |
|------|--:|--:|
| 1 | 0 | -300 |
| 2 | 212 | -212 |
| 3 | 300 | 0 |
| 4 | 212 | 212 |
| 5 | 0 | 300 |
| 6 | -212 | 212 |
| 7 | -300 | 0 |
| 8 | -212 | -212 |

## Districts

| District | X | Z | Notes |
|----------|--:|--:|------|
| Emerald Gardens | -450 | -350 | Forest, mushrooms, bridge, waterfall |
| Harbor | 450 | 350 | Docks, lighthouse, galleon |
| Crystal Caverns | 450 | -350 | Glowing crystals |
| Event Arena | -450 | 350 | Stadium + neon |
| Sky Nest | 0 | -500 | Y≈210; launch pad at Z=-345 (clears Nest1) |

## Hero landmarks (v3.1.3)

Built by `HeroLandmarks.luau` after `ConceptPolish`:

- Moat + **4 arched stone bridges** with wooden rails (~r 118)
- Fortress South Gate (twin towers, warm orange arch glow)
- Circular Night Market canopy + stairs
- Emporium grand stairs, colonnade, gold neon sign
- Sell kiosk yellow roof + floating `$`
- Lab chem tubes, Museum grand dome
- Black Market cat neon sign
- Path trees, island ocean/cliff rim
- **Sky Nest cloud palace** — fluffy cloud island, purple-roof castle, gold courtyard egg, underglow, hanging banners
- **Walkable sky light-bridge** from launch pad `(0,-345)` up to the cloud palace `(0,-500)` Y≈210
- South Gate mass biased north of Nest5 so the south nest stays clear

## Lighting

Readable cozy night (`ClockTime≈20.0`, Brightness 2.35, elevated Ambient/OutdoorAmbient). Never pitch-black. Bloom restrained.

## Systems

- Roads: `MapRoads.luau`
- Plaza: `MapPlaza.luau`
- Buildings: `MapBuildings.luau` + `Architect.luau`
- Concept polish: `ConceptPolish.luau`
- Hero landmarks: `HeroLandmarks.luau`
- Visual quality: `VisualQuality.luau` (dense lamps, pines, plaza egg, night grade)
- World eggs: `WorldEggService.luau`
- Admin: Studio Play → top-left **ADMIN** button
- Map UI / teleport: `MapUI.luau` + `TeleportTo` remote

## Visual target

Official concept boards live in `docs/map-reference/`. Geometry is procedural Roblox parts aiming at that look — not pasted screenshots. Photoreal collage fidelity is limited by Studio primitives; silhouettes and color coding match the boards.
