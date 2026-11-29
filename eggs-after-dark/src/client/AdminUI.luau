--[[
	Owner admin panel — gameplay tools only (economy, eggs, cycle, events, map, players, data).
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))

local AdminUI = {}

local function section(parent, text, order)
	local lab = Instance.new("TextLabel")
	lab.Name = "Section_" .. text
	lab.LayoutOrder = order
	lab.Size = UDim2.new(1, -8, 0, 22)
	lab.BackgroundTransparency = 1
	lab.Font = Enum.Font.GothamBlack
	lab.TextSize = 13
	lab.TextXAlignment = Enum.TextXAlignment.Left
	lab.TextColor3 = Color3.fromRGB(255, 180, 220)
	lab.Text = "— " .. text .. " —"
	lab.Parent = parent
	return lab
end

local function btn(parent, text, order, color)
	local b = Instance.new("TextButton")
	b.Name = text
	b.LayoutOrder = order
	b.Size = UDim2.new(1, -8, 0, 32)
	b.BackgroundColor3 = color or Color3.fromRGB(45, 42, 72)
	b.Font = Enum.Font.GothamBold
	b.TextSize = 13
	b.TextColor3 = Color3.fromRGB(255, 255, 255)
	b.Text = text
	b.AutoButtonColor = true
	b.Parent = parent
	Instance.new("UICorner", b).CornerRadius = UDim.new(0, 8)
	return b
end

function AdminUI.Start(_Hud: any)
	local player = Players.LocalPlayer
	local pg = player:WaitForChild("PlayerGui")

	local check = nil
	pcall(function()
		check = Remotes.Function("AdminCheck"):InvokeServer()
	end)
	if not (check and check.IsAdmin) then
		return
	end

	local gui = Instance.new("ScreenGui")
	gui.Name = "EggsAfterDarkAdmin"
	gui.ResetOnSpawn = false
	gui.DisplayOrder = 120
	gui.IgnoreGuiInset = true
	gui.Parent = pg

	local openBtn = Instance.new("TextButton")
	openBtn.Name = "AdminToggle"
	openBtn.Position = UDim2.new(0, 12, 0, 72)
	openBtn.Size = UDim2.new(0, 110, 0, 36)
	openBtn.BackgroundColor3 = Color3.fromRGB(150, 35, 85)
	openBtn.Font = Enum.Font.GothamBlack
	openBtn.TextSize = 16
	openBtn.TextColor3 = Color3.new(1, 1, 1)
	openBtn.Text = "ADMIN"
	openBtn.ZIndex = 80
	openBtn.Parent = gui
	Instance.new("UICorner", openBtn).CornerRadius = UDim.new(0, 10)
	local stroke = Instance.new("UIStroke")
	stroke.Color = Color3.fromRGB(255, 120, 180)
	stroke.Thickness = 2
	stroke.Parent = openBtn

	local panel = Instance.new("Frame")
	panel.Name = "Panel"
	panel.Visible = false
	panel.Position = UDim2.new(0, 12, 0, 116)
	panel.Size = UDim2.new(0, 300, 0, 520)
	panel.BackgroundColor3 = Color3.fromRGB(14, 12, 28)
	panel.BackgroundTransparency = 0.05
	panel.Parent = gui
	Instance.new("UICorner", panel).CornerRadius = UDim.new(0, 14)
	local pStroke = Instance.new("UIStroke")
	pStroke.Color = Color3.fromRGB(200, 100, 160)
	pStroke.Thickness = 2
	pStroke.Parent = panel

	local title = Instance.new("TextLabel")
	title.BackgroundTransparency = 1
	title.Size = UDim2.new(1, -16, 0, 28)
	title.Position = UDim2.new(0, 8, 0, 6)
	title.Font = Enum.Font.GothamBlack
	title.TextSize = 17
	title.TextXAlignment = Enum.TextXAlignment.Left
	title.TextColor3 = Color3.fromRGB(255, 200, 230)
	title.Text = "Eggs After Dark · Admin"
	title.Parent = panel

	local hint = Instance.new("TextLabel")
	hint.BackgroundTransparency = 1
	hint.Size = UDim2.new(1, -16, 0, 18)
	hint.Position = UDim2.new(0, 8, 0, 32)
	hint.Font = Enum.Font.Gotham
	hint.TextSize = 11
	hint.TextXAlignment = Enum.TextXAlignment.Left
	hint.TextColor3 = Color3.fromRGB(160, 170, 210)
	hint.Text = "Chat: /admin help · F4 toggles panel"
	hint.Parent = panel

	local status = Instance.new("TextLabel")
	status.Name = "Status"
	status.BackgroundTransparency = 1
	status.Size = UDim2.new(1, -16, 0, 36)
	status.Position = UDim2.new(0, 8, 1, -40)
	status.Font = Enum.Font.Gotham
	status.TextSize = 12
	status.TextXAlignment = Enum.TextXAlignment.Left
	status.TextYAlignment = Enum.TextYAlignment.Top
	status.TextWrapped = true
	status.TextColor3 = Color3.fromRGB(180, 200, 255)
	status.Text = "Ready"
	status.Parent = panel

	local scroll = Instance.new("ScrollingFrame")
	scroll.BackgroundTransparency = 1
	scroll.BorderSizePixel = 0
	scroll.Position = UDim2.new(0, 4, 0, 54)
	scroll.Size = UDim2.new(1, -8, 1, -100)
	scroll.CanvasSize = UDim2.new(0, 0, 0, 0)
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
	scroll.ScrollBarThickness = 5
	scroll.Parent = panel
	local list = Instance.new("UIListLayout")
	list.Padding = UDim.new(0, 5)
	list.Parent = scroll
	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, 4)
	pad.PaddingLeft = UDim.new(0, 4)
	pad.PaddingRight = UDim.new(0, 4)
	pad.PaddingBottom = UDim.new(0, 8)
	pad.Parent = scroll

	local function run(action: string, payload: any?)
		local ok, res = pcall(function()
			return Remotes.Function("AdminCommand"):InvokeServer(action, payload or {})
		end)
		if ok and res then
			status.Text = tostring(res.Message or (res.Ok and "OK" or "Failed"))
			status.TextColor3 = if res.Ok then Color3.fromRGB(140, 255, 180) else Color3.fromRGB(255, 140, 140)
		else
			status.Text = "Command error"
			status.TextColor3 = Color3.fromRGB(255, 140, 140)
		end
	end

	local o = 0
	local function nextOrder()
		o += 1
		return o
	end

	-- Economy
	section(scroll, "ECONOMY", nextOrder())
	btn(scroll, "+ $100,000", nextOrder(), Color3.fromRGB(35, 110, 65)).MouseButton1Click:Connect(function()
		run("cash", { amount = 100000 })
	end)
	btn(scroll, "+ $1,000,000", nextOrder(), Color3.fromRGB(30, 95, 55)).MouseButton1Click:Connect(function()
		run("cash", { amount = 1000000 })
	end)
	btn(scroll, "+ $10,000,000", nextOrder(), Color3.fromRGB(25, 80, 45)).MouseButton1Click:Connect(function()
		run("cash", { amount = 10000000 })
	end)
	btn(scroll, "Max Cash", nextOrder(), Color3.fromRGB(20, 70, 40)).MouseButton1Click:Connect(function()
		run("maxcash", {})
	end)
	btn(scroll, "Wipe My Cash", nextOrder(), Color3.fromRGB(90, 40, 40)).MouseButton1Click:Connect(function()
		run("wipecash", {})
	end)
	btn(scroll, "Pay All Players $50k", nextOrder(), Color3.fromRGB(40, 90, 70)).MouseButton1Click:Connect(function()
		run("payall", { amount = 50000 })
	end)

	-- Eggs
	section(scroll, "EGGS / NEST", nextOrder())
	local eggRarities = {
		"Common",
		"Uncommon",
		"Rare",
		"Epic",
		"Legendary",
		"Mythic",
		"Arcane",
		"Infernal",
		"Celestial",
		"Cosmic",
		"Divine",
		"Glitched",
		"Eternal",
		"Singularity",
		"Secret",
	}
	for _, r in eggRarities do
		local rarity = r
		btn(scroll, "Spawn " .. rarity, nextOrder(), Color3.fromRGB(95, 70, 40)).MouseButton1Click:Connect(function()
			run("egg", { rarity = rarity, mutation = "Normal" })
		end)
	end
	btn(scroll, "Spawn Golden Legendary", nextOrder(), Color3.fromRGB(150, 110, 30)).MouseButton1Click:Connect(function()
		run("goldenegg", { rarity = "Legendary" })
	end)
	btn(scroll, "Spawn Neon Mythic", nextOrder(), Color3.fromRGB(40, 110, 120)).MouseButton1Click:Connect(function()
		run("neonegg", { rarity = "Mythic" })
	end)
	btn(scroll, "Spawn Void Singularity", nextOrder(), Color3.fromRGB(70, 40, 110)).MouseButton1Click:Connect(function()
		run("voidegg", { rarity = "Singularity" })
	end)
	btn(scroll, "Spawn One Of Each Rarity", nextOrder(), Color3.fromRGB(110, 80, 50)).MouseButton1Click:Connect(function()
		run("eggeach", {})
	end)
	btn(scroll, "Fill Nest", nextOrder(), Color3.fromRGB(100, 75, 45)).MouseButton1Click:Connect(function()
		run("filleggs", {})
	end)
	btn(scroll, "Clear Nest", nextOrder(), Color3.fromRGB(110, 45, 45)).MouseButton1Click:Connect(function()
		run("clearnest", {})
	end)
	btn(scroll, "Force-Sell Nest Eggs", nextOrder(), Color3.fromRGB(40, 100, 60)).MouseButton1Click:Connect(function()
		run("forcesell", {})
	end)
	btn(scroll, "Respawn World Eggs", nextOrder(), Color3.fromRGB(70, 90, 50)).MouseButton1Click:Connect(function()
		run("worldeggs", {})
	end)

	-- Progression
	section(scroll, "PROGRESSION", nextOrder())
	btn(scroll, "Set Level 50", nextOrder(), Color3.fromRGB(50, 60, 110)).MouseButton1Click:Connect(function()
		run("setlevel", { level = 50 })
	end)
	btn(scroll, "Set Level 100", nextOrder(), Color3.fromRGB(45, 55, 100)).MouseButton1Click:Connect(function()
		run("setlevel", { level = 100 })
	end)
	btn(scroll, "+ 1000 XP", nextOrder(), Color3.fromRGB(55, 65, 120)).MouseButton1Click:Connect(function()
		run("addxp", { amount = 1000 })
	end)
	btn(scroll, "Set Rebirths 5", nextOrder(), Color3.fromRGB(80, 50, 110)).MouseButton1Click:Connect(function()
		run("setrebirths", { amount = 5 })
	end)
	btn(scroll, "Set Rebirths 25", nextOrder(), Color3.fromRGB(70, 45, 100)).MouseButton1Click:Connect(function()
		run("setrebirths", { amount = 25 })
	end)
	btn(scroll, "Free Rebirth Now", nextOrder(), Color3.fromRGB(100, 60, 130)).MouseButton1Click:Connect(function()
		run("freerebirth", {})
	end)
	btn(scroll, "Unlock Full Collection", nextOrder(), Color3.fromRGB(60, 90, 130)).MouseButton1Click:Connect(function()
		run("unlockall", {})
	end)
	btn(scroll, "Skip Tutorial", nextOrder(), Color3.fromRGB(55, 70, 100)).MouseButton1Click:Connect(function()
		run("skiptutorial", {})
	end)
	btn(scroll, "Claim Daily (reset)", nextOrder(), Color3.fromRGB(120, 90, 40)).MouseButton1Click:Connect(function()
		run("claimdaily", {})
	end)
	btn(scroll, "Luck Buff 5 min", nextOrder(), Color3.fromRGB(90, 70, 140)).MouseButton1Click:Connect(function()
		run("luck", { seconds = 300 })
	end)
	btn(scroll, "MAX ALL PROGRESSION", nextOrder(), Color3.fromRGB(130, 40, 90)).MouseButton1Click:Connect(function()
		run("maxstats", {})
	end)

	-- Cycle / events
	section(scroll, "CYCLE / EVENTS", nextOrder())
	btn(scroll, "Force Night", nextOrder(), Color3.fromRGB(40, 35, 90)).MouseButton1Click:Connect(function()
		run("night", {})
	end)
	btn(scroll, "Force Day", nextOrder(), Color3.fromRGB(90, 80, 50)).MouseButton1Click:Connect(function()
		run("day", {})
	end)
	btn(scroll, "Start Night Event", nextOrder(), Color3.fromRGB(120, 40, 70)).MouseButton1Click:Connect(function()
		run("startevent", {})
	end)
	btn(scroll, "End Night Event", nextOrder(), Color3.fromRGB(80, 40, 60)).MouseButton1Click:Connect(function()
		run("endevent", {})
	end)
	btn(scroll, "Announce Test Message", nextOrder(), Color3.fromRGB(60, 60, 100)).MouseButton1Click:Connect(function()
		run("announce", { text = "ADMIN TEST — Eggs After Dark" })
	end)
	btn(scroll, "Sync Steal Prompts", nextOrder(), Color3.fromRGB(70, 55, 90)).MouseButton1Click:Connect(function()
		run("syncsteal", {})
	end)

	-- Map
	section(scroll, "MAP", nextOrder())
	btn(scroll, "Rebuild World Map", nextOrder(), Color3.fromRGB(130, 45, 45)).MouseButton1Click:Connect(function()
		run("rebuild", {})
	end)
	local locs = {}
	for name in MasterLayout.Teleports do
		table.insert(locs, name)
	end
	table.sort(locs)
	for _, loc in locs do
		local locName = loc
		btn(scroll, "TP → " .. locName, nextOrder(), Color3.fromRGB(40, 50, 85)).MouseButton1Click:Connect(function()
			run("tp", { location = locName })
		end)
	end

	-- Players / data / debug
	section(scroll, "PLAYERS / DATA", nextOrder())
	btn(scroll, "List Online Players", nextOrder(), Color3.fromRGB(50, 55, 85)).MouseButton1Click:Connect(function()
		run("players", {})
	end)
	btn(scroll, "My Plot Info", nextOrder(), Color3.fromRGB(50, 55, 85)).MouseButton1Click:Connect(function()
		run("plotinfo", {})
	end)
	btn(scroll, "Dump My Profile", nextOrder(), Color3.fromRGB(50, 55, 85)).MouseButton1Click:Connect(function()
		run("dumpprofile", {})
	end)
	btn(scroll, "Server Status", nextOrder(), Color3.fromRGB(50, 55, 85)).MouseButton1Click:Connect(function()
		run("status", {})
	end)
	btn(scroll, "Heal / Respawn Me", nextOrder(), Color3.fromRGB(45, 85, 70)).MouseButton1Click:Connect(function()
		run("heal", {})
	end)
	btn(scroll, "Save My Profile", nextOrder(), Color3.fromRGB(40, 80, 90)).MouseButton1Click:Connect(function()
		run("save", {})
	end)
	btn(scroll, "Save All Profiles", nextOrder(), Color3.fromRGB(35, 70, 80)).MouseButton1Click:Connect(function()
		run("saveall", {})
	end)
	btn(scroll, "WIPE MY PROFILE (confirm)", nextOrder(), Color3.fromRGB(120, 30, 30)).MouseButton1Click:Connect(function()
		run("wipeprofile", { confirm = true })
	end)
	btn(scroll, "Command Help", nextOrder(), Color3.fromRGB(55, 55, 80)).MouseButton1Click:Connect(function()
		run("help", {})
	end)

	local function toggle()
		panel.Visible = not panel.Visible
	end
	openBtn.MouseButton1Click:Connect(toggle)
	UserInputService.InputBegan:Connect(function(input, processed)
		if processed then
			return
		end
		if input.KeyCode == Enum.KeyCode.F4 then
			toggle()
		end
	end)

	print("[EggsAfterDark] AdminUI ready — full toolkit")
end

return AdminUI
