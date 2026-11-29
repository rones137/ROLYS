local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local Hud = require(script:WaitForChild("Hud"))
local ShopUI = require(script:WaitForChild("ShopUI"))
local Effects = require(script:WaitForChild("Effects"))

Remotes.Ensure()
Hud.Start()
ShopUI.Start(Hud.GetGui())
Effects.Start()

print(string.format("[%s] client ready for %s — v%s", GameInfo.Name, Players.LocalPlayer.Name, GameInfo.Version))
