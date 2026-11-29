# Eggs After Dark

Neon heist collector for Roblox: **hatch rare eggs by day, steal and stash by night**.

## How to play

1. Claim a **nest** when you join (ring of plots around the plaza).
2. **Day** — buy eggs from the HUD shop, watch them grow in value.
3. **Sell** at the green market pad (or HUD **SELL ALL**).
4. **Night** — hold **Steal** on someone else’s egg, run home, touch your nest marker to stash.
5. Get **busted** if another player tags you while you’re carrying a stolen egg.

Rarities: Common → Rare → Epic → Legendary → Mythic.

## Connect Cursor to Roblox

See **[CONNECT.md](./CONNECT.md)** for Rojo + Studio setup.

```sh
cd eggs-after-dark
rokit trust rojo-rbx/rojo
rokit install
rojo serve
```

Then open the Rojo plugin in Studio and **Connect**. Press Play.

## Project layout

```
eggs-after-dark/
  default.project.json
  rokit.toml
  src/
    shared/    # GameInfo, Remotes
    server/    # world, cycle, plots, eggs, steal, bust
    client/    # HUD, shop, effects
```
