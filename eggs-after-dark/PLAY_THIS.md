# Open PLAY.zip → EggsAfterDark.rbxlx → click Play (F5)

## Admin (Studio)
After Play, top-left **ADMIN** button appears automatically in Studio.
Use it to: give cash, spawn eggs, teleport, force night, rebuild map.

Published games: add your Roblox UserId to `GameInfo.AdminUserIds`, or you get admin as place Creator.

## If the map looks wrong
1. Make sure you downloaded the **latest** PLAY.zip from the PR branch.
2. Press Play (F5) — the map builds at runtime (not what you see in Edit mode).
3. Use ADMIN → **Force Cozy Night** and **Rebuild Map**.
4. Look for Output: `WorldBuilder.Build OK — concept map live` and `MapVersion=15`.
