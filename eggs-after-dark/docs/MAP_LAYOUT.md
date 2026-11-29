# Egg City — Master Layout (v13 / game v3.1.1)

Official coordinates from the concept map. Source of truth: `src/shared/MasterLayout.luau`.

**Axes:** Plaza `(0,0)` · **+X East** · **-X West** · **+Z South** · **-Z North**

Reference art: `docs/map-reference/`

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
| Daily / golden pad | -40 | -140 |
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
| Emerald Gardens | -450 | -350 | Forest |
| Harbor | 450 | 350 | Docks |
| Crystal Caverns | 450 | -350 | Crystals |
| Event Arena | -450 | 350 | Stadium |
| Sky Nest | 0 | -500 | Y≈200; launch pad at Z=-320 |

## Lighting

Cozy readable night (`ClockTime≈20.2`, elevated Ambient/OutdoorAmbient). Never pitch-black.

## Systems

- Roads: `MapRoads.luau`
- Plaza: `MapPlaza.luau`
- Buildings: `MapBuildings.luau` + `Architect.luau`
- Concept polish: `ConceptPolish.luau` (mushrooms, lighthouse stripes, crystals, arena neon, sky palace, nest pedestals)
- World eggs: `WorldEggService.luau`
- Map UI / teleport: `MapUI.luau` + `TeleportTo` remote

## Visual target

Official concept boards live in `docs/map-reference/`. Geometry is procedural Roblox parts aiming at that look — not pasted screenshots.
