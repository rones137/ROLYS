# Eggs After Dark — Egg City (The Neon Nest)

## Play this (Roblox Studio)

1. Download **`PLAY.zip`** and unzip it
2. Double-click **`EggsAfterDark.rbxlx`** (opens in Roblox Studio)
3. Click the blue **Play** button at the top (or press **F5**)
4. You should spawn near a giant golden egg with buildings, cyan **BUY** pad, green **SELL** pad, and 8 nests

You should **not** see a “PRESS PLAY” rock anymore — that was a bad preview and is gone.

If Play still looks empty, open **View → Output** in Studio and look for lines starting with `[EggsAfterDark]`. Send those lines if you need help.

### Download

From this branch: `eggs-after-dark/PLAY.zip`

### Rojo (optional)

```sh
cd eggs-after-dark
rokit install
rojo serve
```

Studio → Rojo plugin → Connect → Play.

Enable **Game Settings → Security → Studio Access to API Services** for DataStore saves in Studio.

## Controls

| UI | What it does |
|----|----------------|
| **SHOP** (right) | Buy Common→Arcane + Mystery Eggs |
| **SELL ALL EGGS** (right) | Sell nest eggs for cash |
| Bottom nav | Bag, Nest upgrades, Quests, More (codes) |
| Cyan shop pad | Open shop (proximity) |
| Green sell pad | Sell via proximity prompt |
| Mutation Lab | Re-roll mutations |

## Docs

- Economy / 15 ranks: `docs/README.md`
