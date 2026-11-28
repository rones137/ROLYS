# Eggs After Dark

Roblox game prototype: hatch rare eggs by day, steal and survive by night.

## Connect Cursor to Roblox

See **[CONNECT.md](./CONNECT.md)** for the full Rojo + Studio setup.

Quick start (on your PC, with Studio installed):

```sh
cd eggs-after-dark
rokit trust rojo-rbx/rojo
rokit install
rojo serve
```

Then open the Rojo plugin in Studio and Connect.

## Project layout

```
eggs-after-dark/
  default.project.json   # Rojo map into DataModel
  rokit.toml             # Pinned Rojo version
  src/
    server/              # ServerScriptService
    client/              # StarterPlayerScripts
    shared/              # ReplicatedStorage
```
