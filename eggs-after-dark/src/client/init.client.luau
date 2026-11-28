local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local player = Players.LocalPlayer

print(string.format("[%s] client ready for %s — v%s", GameInfo.Name, player.Name, GameInfo.Version))

-- Placeholder HUD hint (replaced later with real UI)
local playerGui = player:WaitForChild("PlayerGui")
local screen = Instance.new("ScreenGui")
screen.Name = "EggsAfterDarkHud"
screen.ResetOnSpawn = false
screen.Parent = playerGui

local label = Instance.new("TextLabel")
label.Name = "Title"
label.Size = UDim2.fromScale(1, 0.08)
label.Position = UDim2.fromScale(0, 0)
label.BackgroundTransparency = 1
label.Text = GameInfo.Name .. " — connect works!"
label.TextColor3 = Color3.fromRGB(255, 230, 120)
label.TextScaled = true
label.Font = Enum.Font.GothamBold
label.Parent = screen
