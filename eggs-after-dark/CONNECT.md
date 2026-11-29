# Connect Cursor ↔ Roblox (Eggs After Dark)

Rojo is the bridge. Cursor edits Luau files in this folder; Roblox Studio receives them through the Rojo plugin.

```
Cursor (edits files)  →  rojo serve  →  Rojo plugin  →  Roblox Studio
```

## Important

- **Roblox Studio must run on your computer** (Windows or Mac). It cannot run inside a Cloud Agent VM.
- For **live sync while chatting with Cursor**, use **Cursor Desktop** on the same machine as Studio.
- If you use a **Cloud Agent**, it can write/push code here; you pull and run `rojo serve` locally to sync into Studio.

## One-time setup on your PC

### 1. Install Roblox Studio
Download from https://create.roblox.com and sign in.

### 2. Install Rokit + Rojo (CLI)
In a terminal (PowerShell on Windows, Terminal on Mac):

**Mac / Linux**
```sh
curl -sSf https://raw.githubusercontent.com/rojo-rbx/rokit/main/scripts/install.sh | bash
```

**Windows (PowerShell)**
```powershell
Invoke-RestMethod https://raw.githubusercontent.com/rojo-rbx/rokit/main/scripts/install.ps1 | Invoke-Expression
```

Then from this folder:
```sh
cd eggs-after-dark
rokit trust rojo-rbx/rojo
rokit install
rojo --version
```

### 3. Install the Rojo plugin in Studio
Either:
- Install from the Creator Store: search **Rojo**, or
- Run: `rojo plugin install`

### 4. Open this project in Cursor Desktop
Open the `ROLYS` repo (or at least `eggs-after-dark`) in Cursor on your PC.

## Every time you develop

```sh
cd eggs-after-dark
rokit install          # if tools are missing
rojo serve             # starts sync server (usually localhost:34872)
```

Then in Roblox Studio:
1. Create a new Baseplate place (or open a saved place for this game).
2. Open the **Rojo** plugin.
3. Click **Connect** (default `localhost:34872`).
4. You should see scripts appear under Server / Client / Shared.

Now when Cursor (or you) edits files under `eggs-after-dark/src/`, Studio updates automatically.

## Optional: build a place file

```sh
rojo build -o EggsAfterDark.rbxl
```

Open `EggsAfterDark.rbxl` in Studio, then connect Rojo for live edits.

## Folder map

| On disk | In Studio |
|---|---|
| `src/server/` | `ServerScriptService.Server` |
| `src/client/` | `StarterPlayer.StarterPlayerScripts.Client` |
| `src/shared/` | `ReplicatedStorage.Shared` |

## Cloud Agent workflow (no live Studio link)

1. Ask the Cloud Agent to change game code.
2. Agent commits/pushes to GitHub.
3. On your PC: `git pull`
4. With `rojo serve` running + Studio connected, changes sync in.
