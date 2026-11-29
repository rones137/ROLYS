local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local Hud = require(script:WaitForChild("Hud"))
local ShopUI = require(script:WaitForChild("ShopUI"))
local UIController = require(script:WaitForChild("UIController"))
local Effects = require(script:WaitForChild("Effects"))
local SoundController = require(script:WaitForChild("SoundController"))
local CombatController = require(script:WaitForChild("CombatController"))
local InteractController = require(script:WaitForChild("InteractController"))

Remotes.Ensure()
Hud.Start()
ShopUI.Start(Hud)
UIController.Start(Hud)
Effects.Start()
SoundController.Start()
CombatController.Start(Hud)
InteractController.Start(Hud)

print(string.format("[%s] client ready for %s — v%s", GameInfo.Name, Players.LocalPlayer.Name, GameInfo.Version))
