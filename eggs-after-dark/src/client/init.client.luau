local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local StarterGui = game:GetService("StarterGui")

local function showBootError(msg: string)
	warn("[EggsAfterDark] CLIENT ERROR:", msg)
	local pg = Players.LocalPlayer:WaitForChild("PlayerGui")
	local gui = Instance.new("ScreenGui")
	gui.Name = "EggsAfterDarkBootError"
	gui.ResetOnSpawn = false
	gui.DisplayOrder = 1000
	gui.Parent = pg
	local label = Instance.new("TextLabel")
	label.Size = UDim2.new(0.9, 0, 0, 80)
	label.Position = UDim2.new(0.05, 0, 0.4, 0)
	label.BackgroundColor3 = Color3.fromRGB(80, 20, 30)
	label.TextColor3 = Color3.fromRGB(255, 220, 220)
	label.Font = Enum.Font.GothamBold
	label.TextScaled = true
	label.Text = "Eggs After Dark client error:\n" .. msg
	label.Parent = gui
	Instance.new("UICorner", label).CornerRadius = UDim.new(0, 12)
end

local okShared, GameInfo = pcall(function()
	return require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
end)
if not okShared then
	showBootError(tostring(GameInfo))
	return
end

local okRemotes, Remotes = pcall(function()
	return require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
end)
if not okRemotes then
	showBootError(tostring(Remotes))
	return
end

pcall(function()
	Remotes.Ensure()
end)

local function safeStart(name: string, fn: () -> ())
	local ok, err = pcall(fn)
	if not ok then
		showBootError(name .. ": " .. tostring(err))
		warn("[EggsAfterDark] failed", name, err)
	end
end

local Hud
safeStart("Hud", function()
	Hud = require(script:WaitForChild("Hud"))
	Hud.Start()
end)
if not Hud then
	return
end

safeStart("ShopUI", function()
	require(script:WaitForChild("ShopUI")).Start(Hud)
end)
safeStart("UIController", function()
	require(script:WaitForChild("UIController")).Start(Hud)
end)
safeStart("MapUI", function()
	require(script:WaitForChild("MapUI")).Start(Hud)
end)
safeStart("AdminUI", function()
	require(script:WaitForChild("AdminUI")).Start(Hud)
end)
safeStart("Effects", function()
	require(script:WaitForChild("Effects")).Start()
end)
safeStart("SoundController", function()
	require(script:WaitForChild("SoundController")).Start()
end)
safeStart("CombatController", function()
	require(script:WaitForChild("CombatController")).Start(Hud)
end)
safeStart("InteractController", function()
	require(script:WaitForChild("InteractController")).Start(Hud)
end)

pcall(function()
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, true)
end)

print(string.format("[%s] client ready for %s — v%s", GameInfo.Name, Players.LocalPlayer.Name, GameInfo.Version))
