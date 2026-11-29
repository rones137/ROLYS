# Eggs After Dark — economy & ranks (v3.0)

## 15 ranks

| # | Rank | Shop | Base | Earn/s | Grow/s | Cap | Look |
|---|---|---|---|---|---|---|---|
| 1 | Common | $25 | $30 | 0.5 | 1 | $150 | Cream shell, brown speckles |
| 2 | Uncommon | $50 | $60 | 0.9 | 1.4 | $280 | Soft green, leaf veins |
| 3 | Rare | $75 | $95 | 1.5 | 2 | $475 | Glossy blue, white sparkles |
| 4 | Epic | $200 | $260 | 4 | 4 | $1,300 | Deep purple galaxy aura |
| 5 | Legendary | $500 | $700 | 10 | 8 | $3,500 | Polished gold + flames |
| 6 | Mythic | $1,200 | $1,800 | 25 | 15 | $9,000 | Hot-pink crystal cracks |
| 7 | Arcane | $3,500 | $4,800 | 45 | 28 | $22,000 | Indigo + orbiting runes |
| 8 | Infernal | — | $12,000 | 80 | 50 | $55,000 | Charred molten cracks (glows) |
| 9 | Celestial | — | $28,000 | 140 | 90 | $130,000 | Sky-blue + halo (glows) |
| 10 | Cosmic | — | $65,000 | 260 | 160 | $300,000 | Navy nebula + planets |
| 11 | Divine | — | $150,000 | 420 | 280 | $700,000 | White-gold + halo |
| 12 | Glitched | — | $280,000 | 700 | 420 | $1.3M | Cyan/magenta flicker |
| 13 | Eternal | — | $520,000 | 1,100 | 700 | $2.4M | Silver clock gears |
| 14 | Singularity | — | $950,000 | 1,800 | 1,100 | $4.5M | Pitch black + white ring |
| 15 | Secret | — | $1.8M | 3,200 | 2,000 | $9M | Rainbow cycle |

Shop sells **Common → Arcane**. Ranks 8–15 come from Mystery Eggs, Night Market, and events.

## Mystery eggs

| Egg | Price | Range | Notes |
|---|---|---|---|
| Mystery Egg | $100 | Common → Legendary | Fair early gamble |
| Arcane Mystery | $2,000 | Epic → Celestial | Mid game |
| Cosmic Mystery | $80,000 | Infernal → Eternal | Late |
| Omega Mystery | $750,000 | Divine → Secret | Secret ~0.57%, Singularity ~2.8% |

Lucky buff (Night Market potion / codes / Lucky Night) boosts **Epic+** weights.

## Mutations (every buy / hatch)

| Mutation | Mult | Weight |
|---|---|---|
| Normal | ×1 | ~85% |
| Golden | ×2 | 10% |
| Neon | ×3 | 4% |
| Void | ×5 | 1% |

Mutation Lab can re-roll (never worse; ~22% fizzle). Fee scales with current mult.

## Special

- **Golden Dragon** (Dragon Night / Sky Nest / Dragon Cave): **Divine**, $150,000 starting value, Golden mutation.
- Cash display uses commas; soft ceiling prevents overflow.
- Index bonuses scale with rank `IndexBonus` / BaseValue.
- Rebirth cost: `$8,000 × 2.15^rebirths`.

## Codes

`NEONNEST`, `EGGCITY`, `YOLKING`, `DRAGON`, `STREAK7` — redeem in **More**.

## Monetization stubs

Paste Creator Hub IDs into `GameInfo.Passes` / `GameInfo.Products` (`Id = 0` → real id). See `MonetizationConfig.luau`.
