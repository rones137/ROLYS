local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local Hud = {}

local player = Players.LocalPlayer
local gui: ScreenGui
local phaseLabel: TextLabel
local timerLabel: TextLabel
local cashLabel: TextLabel
local eggsLabel: TextLabel
local levelLabel: TextLabel
local xpBar: Frame
local eventLabel: TextLabel
local carryLabel: TextLabel
local toastLabel: TextLabel
local flashFrame: Frame
local announceLabel: TextLabel
local menuOpen = false
local panels: { [string]: Frame } = {}
local phase = GameInfo.Phases.Day
local endsAt = 0

local function formatTime(seconds: number): string
	seconds = math.max(0, math.floor(seconds))
	return string.format("%d:%02d", math.floor(seconds / 60), seconds % 60)
end

function Hud.Toast(text: string, kind: string?)
	toastLabel.Text = text
	if kind == "error" then
		toastLabel.TextColor3 = Color3.fromRGB(255, 120, 120)
	elseif kind == "success" then
		toastLabel.TextColor3 = Color3.fromRGB(120, 255, 170)
	else
		toastLabel.TextColor3 = Color3.fromRGB(230, 230, 255)
	end
	toastLabel.TextTransparency = 0
	task.delay(3.2, function()
		if toastLabel.Text == text then
			TweenService:Create(toastLabel, TweenInfo.new(0.5), { TextTransparency = 1 }):Play()
		end
	end)
end

function Hud.GetGui(): ScreenGui
	return gui
end

function Hud.RegisterPanel(name: string, frame: Frame)
	panels[name] = frame
	frame.Visible = false
end

function Hud.CloseAllPanels()
	for _, frame in panels do
		frame.Visible = false
	end
	menuOpen = false
end

function Hud.OpenPanel(name: string)
	local frame = panels[name]
	if not frame then
		warn("[EggsAfterDark] Missing panel:", name)
		Hud.Toast("Menu missing: " .. name, "error")
		return
	end
	Hud.CloseAllPanels()
	frame.Visible = true
	menuOpen = true
end

function Hud.TogglePanel(name: string)
	local frame = panels[name]
	if not frame then
		warn("[EggsAfterDark] Missing panel:", name)
		Hud.Toast("Menu missing: " .. name .. " — rejoin?", "error")
		return
	end
	if frame.Visible then
		Hud.CloseAllPanels()
		return
	end
	Hud.OpenPanel(name)
end

local function setPhaseVisual()
	if phase == GameInfo.Phases.Night then
		phaseLabel.Text = "NIGHT — HEIST"
		phaseLabel.TextColor3 = Color3.fromRGB(220, 140, 255)
	else
		phaseLabel.Text = "DAY — MARKET"
		phaseLabel.TextColor3 = Color3.fromRGB(255, 230, 120)
	end
end

local function applyProfile(profile: any)
	if typeof(profile) ~= "table" then
		return
	end
	cashLabel.Text = GameInfo.FormatCash(profile.Cash or 0)
	eggsLabel.Text = "Eggs: " .. tostring(profile.Eggs or 0)
	levelLabel.Text = "Lv " .. tostring(profile.Level or 1)
	local xp = profile.XP or 0
	local need = profile.XPNeeded or 100
	local pct = math.clamp(need > 0 and xp / need or 0, 0, 1)
	xpBar.Size = UDim2.new(pct, 0, 1, 0)
end

local function makeNavButton(parent: Frame, text: string, order: number, panelName: string)
	local btn = Instance.new("TextButton")
	btn.Name = panelName
	btn.Size = UDim2.new(0, 72, 0, 44)
	btn.BackgroundColor3 = Color3.fromRGB(24, 18, 45)
	btn.Font = Enum.Font.GothamBold
	btn.TextScaled = true
	btn.TextColor3 = Color3.fromRGB(220, 210, 255)
	btn.Text = text
	btn.LayoutOrder = order
	btn.Parent = parent
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, 10)
	c.Parent = btn
	local s = Instance.new("UIStroke")
	s.Color = Color3.fromRGB(120, 80, 255)
	s.Thickness = 1
	s.Transparency = 0.4
	s.Parent = btn
	btn.MouseButton1Click:Connect(function()
		Hud.TogglePanel(panelName)
	end)
	return btn
end

function Hud.Start()
	local playerGui = player:WaitForChild("PlayerGui")
	local existing = playerGui:FindFirstChild("EggsAfterDarkHud")
	if existing then
		existing:Destroy()
	end

	gui = Instance.new("ScreenGui")
	gui.Name = "EggsAfterDarkHud"
	gui.ResetOnSpawn = false
	gui.IgnoreGuiInset = true
	gui.DisplayOrder = 50
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	gui.Parent = playerGui

	flashFrame = Instance.new("Frame")
	flashFrame.Size = UDim2.fromScale(1, 1)
	flashFrame.BackgroundTransparency = 1
	flashFrame.BorderSizePixel = 0
	flashFrame.ZIndex = 20
	flashFrame.Parent = gui

	local top = Instance.new("Frame")
	top.Name = "TopBar"
	top.Size = UDim2.new(1, 0, 0, 86)
	top.BackgroundColor3 = Color3.fromRGB(10, 12, 28)
	top.BackgroundTransparency = 0.2
	top.BorderSizePixel = 0
	top.Parent = gui

	phaseLabel = Instance.new("TextLabel")
	phaseLabel.BackgroundTransparency = 1
	phaseLabel.Position = UDim2.new(0, 12, 0, 8)
	phaseLabel.Size = UDim2.new(0.5, 0, 0, 30)
	phaseLabel.Font = Enum.Font.GothamBlack
	phaseLabel.TextXAlignment = Enum.TextXAlignment.Left
	phaseLabel.TextScaled = true
	phaseLabel.Parent = top

	timerLabel = Instance.new("TextLabel")
	timerLabel.BackgroundTransparency = 1
	timerLabel.Position = UDim2.new(0, 12, 0, 38)
	timerLabel.Size = UDim2.new(0.4, 0, 0, 22)
	timerLabel.Font = Enum.Font.GothamBold
	timerLabel.TextXAlignment = Enum.TextXAlignment.Left
	timerLabel.TextColor3 = Color3.fromRGB(220, 230, 255)
	timerLabel.TextScaled = true
	timerLabel.Text = "0:00"
	timerLabel.Parent = top

	eventLabel = Instance.new("TextLabel")
	eventLabel.BackgroundTransparency = 1
	eventLabel.Position = UDim2.new(0, 12, 0, 60)
	eventLabel.Size = UDim2.new(0.55, 0, 0, 20)
	eventLabel.Font = Enum.Font.Gotham
	eventLabel.TextXAlignment = Enum.TextXAlignment.Left
	eventLabel.TextColor3 = Color3.fromRGB(255, 180, 120)
	eventLabel.TextScaled = true
	eventLabel.Text = ""
	eventLabel.Parent = top

	cashLabel = Instance.new("TextLabel")
	cashLabel.AnchorPoint = Vector2.new(1, 0)
	cashLabel.Position = UDim2.new(1, -12, 0, 8)
	cashLabel.Size = UDim2.new(0.28, 0, 0, 28)
	cashLabel.BackgroundTransparency = 1
	cashLabel.Font = Enum.Font.GothamBlack
	cashLabel.TextXAlignment = Enum.TextXAlignment.Right
	cashLabel.TextColor3 = Color3.fromRGB(120, 255, 170)
	cashLabel.TextScaled = true
	cashLabel.Text = "$0"
	cashLabel.Parent = top

	eggsLabel = Instance.new("TextLabel")
	eggsLabel.AnchorPoint = Vector2.new(1, 0)
	eggsLabel.Position = UDim2.new(1, -12, 0, 36)
	eggsLabel.Size = UDim2.new(0.28, 0, 0, 20)
	eggsLabel.BackgroundTransparency = 1
	eggsLabel.Font = Enum.Font.GothamBold
	eggsLabel.TextXAlignment = Enum.TextXAlignment.Right
	eggsLabel.TextColor3 = Color3.fromRGB(200, 210, 255)
	eggsLabel.TextScaled = true
	eggsLabel.Text = "Eggs: 0"
	eggsLabel.Parent = top

	levelLabel = Instance.new("TextLabel")
	levelLabel.AnchorPoint = Vector2.new(0.5, 0)
	levelLabel.Position = UDim2.new(0.5, 0, 0, 8)
	levelLabel.Size = UDim2.new(0.2, 0, 0, 22)
	levelLabel.BackgroundTransparency = 1
	levelLabel.Font = Enum.Font.GothamBold
	levelLabel.TextColor3 = Color3.fromRGB(255, 230, 140)
	levelLabel.TextScaled = true
	levelLabel.Text = "Lv 1"
	levelLabel.Parent = top

	local xpBack = Instance.new("Frame")
	xpBack.AnchorPoint = Vector2.new(0.5, 0)
	xpBack.Position = UDim2.new(0.5, 0, 0, 34)
	xpBack.Size = UDim2.new(0.22, 0, 0, 10)
	xpBack.BackgroundColor3 = Color3.fromRGB(30, 30, 50)
	xpBack.BorderSizePixel = 0
	xpBack.Parent = top
	local xpCorner = Instance.new("UICorner")
	xpCorner.CornerRadius = UDim.new(1, 0)
	xpCorner.Parent = xpBack
	xpBar = Instance.new("Frame")
	xpBar.Size = UDim2.new(0, 0, 1, 0)
	xpBar.BackgroundColor3 = Color3.fromRGB(140, 100, 255)
	xpBar.BorderSizePixel = 0
	xpBar.Parent = xpBack
	local xpBarCorner = Instance.new("UICorner")
	xpBarCorner.CornerRadius = UDim.new(1, 0)
	xpBarCorner.Parent = xpBar

	carryLabel = Instance.new("TextLabel")
	carryLabel.AnchorPoint = Vector2.new(0.5, 0)
	carryLabel.Position = UDim2.new(0.5, 0, 0, 96)
	carryLabel.Size = UDim2.new(0.5, 0, 0, 28)
	carryLabel.BackgroundColor3 = Color3.fromRGB(80, 20, 30)
	carryLabel.BackgroundTransparency = 0.3
	carryLabel.Font = Enum.Font.GothamBlack
	carryLabel.TextScaled = true
	carryLabel.TextColor3 = Color3.fromRGB(255, 120, 120)
	carryLabel.Text = ""
	carryLabel.Visible = false
	carryLabel.Parent = gui
	Instance.new("UICorner", carryLabel).CornerRadius = UDim.new(0, 8)

	toastLabel = Instance.new("TextLabel")
	toastLabel.AnchorPoint = Vector2.new(0.5, 0)
	toastLabel.Position = UDim2.new(0.5, 0, 0, 132)
	toastLabel.Size = UDim2.new(0.72, 0, 0, 34)
	toastLabel.BackgroundColor3 = Color3.fromRGB(12, 10, 24)
	toastLabel.BackgroundTransparency = 0.3
	toastLabel.Font = Enum.Font.GothamBold
	toastLabel.TextScaled = true
	toastLabel.TextTransparency = 1
	toastLabel.Text = ""
	toastLabel.Parent = gui
	Instance.new("UICorner", toastLabel).CornerRadius = UDim.new(0, 8)

	announceLabel = Instance.new("TextLabel")
	announceLabel.AnchorPoint = Vector2.new(0.5, 0)
	announceLabel.Position = UDim2.new(0.5, 0, 0.18, 0)
	announceLabel.Size = UDim2.new(0.8, 0, 0, 48)
	announceLabel.BackgroundTransparency = 1
	announceLabel.Font = Enum.Font.GothamBlack
	announceLabel.TextScaled = true
	announceLabel.TextColor3 = Color3.fromRGB(255, 230, 140)
	announceLabel.TextStrokeTransparency = 0.3
	announceLabel.TextTransparency = 1
	announceLabel.Text = ""
	announceLabel.ZIndex = 25
	announceLabel.Parent = gui

	-- Bottom nav (mobile friendly)
	local nav = Instance.new("Frame")
	nav.Name = "Nav"
	nav.AnchorPoint = Vector2.new(0.5, 1)
	nav.Position = UDim2.new(0.5, 0, 1, -10)
	nav.Size = UDim2.new(0, 620, 0, 52)
	nav.BackgroundColor3 = Color3.fromRGB(12, 10, 28)
	nav.BackgroundTransparency = 0.15
	nav.Parent = gui
	Instance.new("UICorner", nav).CornerRadius = UDim.new(0, 14)
	local layout = Instance.new("UIListLayout")
	layout.FillDirection = Enum.FillDirection.Horizontal
	layout.HorizontalAlignment = Enum.HorizontalAlignment.Center
	layout.Padding = UDim.new(0, 6)
	layout.Parent = nav
	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, 4)
	pad.PaddingBottom = UDim.new(0, 4)
	pad.Parent = nav

	makeNavButton(nav, "Shop", 1, "Shop")
	makeNavButton(nav, "Bag", 2, "Bag")
	makeNavButton(nav, "Map", 3, "Map")
	makeNavButton(nav, "Nest", 4, "Upgrades")
	makeNavButton(nav, "Quests", 5, "Quests")
	makeNavButton(nav, "More", 6, "More")

	-- Giant unmissable SHOP button (right side)
	local shopBtn = Instance.new("TextButton")
	shopBtn.Name = "GiantShopButton"
	shopBtn.AnchorPoint = Vector2.new(1, 0.5)
	shopBtn.Position = UDim2.new(1, -16, 0.45, 0)
	shopBtn.Size = UDim2.new(0, 140, 0, 140)
	shopBtn.BackgroundColor3 = Color3.fromRGB(20, 140, 180)
	shopBtn.Font = Enum.Font.GothamBlack
	shopBtn.TextScaled = true
	shopBtn.TextColor3 = Color3.fromRGB(255, 255, 255)
	shopBtn.Text = "SHOP\nBUY EGGS"
	shopBtn.ZIndex = 50
	shopBtn.Parent = gui
	Instance.new("UICorner", shopBtn).CornerRadius = UDim.new(0, 20)
	local shopStroke = Instance.new("UIStroke")
	shopStroke.Color = Color3.fromRGB(120, 240, 255)
	shopStroke.Thickness = 4
	shopStroke.Parent = shopBtn
	task.spawn(function()
		while shopBtn.Parent do
			TweenService:Create(shopBtn, TweenInfo.new(0.7, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), {
				Size = UDim2.new(0, 150, 0, 150),
			}):Play()
			task.wait(0.7)
			TweenService:Create(shopBtn, TweenInfo.new(0.7, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), {
				Size = UDim2.new(0, 140, 0, 140),
			}):Play()
			task.wait(0.7)
		end
	end)
	shopBtn.Active = true
	shopBtn.AutoButtonColor = true
	shopBtn.MouseButton1Click:Connect(function()
		Hud.OpenPanel("Shop")
	end)

	-- Giant SELL button under shop
	local sellBtn = Instance.new("TextButton")
	sellBtn.Name = "GiantSellButton"
	sellBtn.AnchorPoint = Vector2.new(1, 0.5)
	sellBtn.Position = UDim2.new(1, -16, 0.62, 0)
	sellBtn.Size = UDim2.new(0, 140, 0, 70)
	sellBtn.BackgroundColor3 = Color3.fromRGB(30, 120, 70)
	sellBtn.Font = Enum.Font.GothamBlack
	sellBtn.TextScaled = true
	sellBtn.TextColor3 = Color3.fromRGB(200, 255, 210)
	sellBtn.Text = "SELL\nALL EGGS"
	sellBtn.ZIndex = 50
	sellBtn.Active = true
	sellBtn.Parent = gui
	Instance.new("UICorner", sellBtn).CornerRadius = UDim.new(0, 16)
	local sellStroke = Instance.new("UIStroke")
	sellStroke.Color = Color3.fromRGB(120, 255, 160)
	sellStroke.Thickness = 3
	sellStroke.Parent = sellBtn
	sellBtn.MouseButton1Click:Connect(function()
		local ok, result = pcall(function()
			return Remotes.Function("SellEggs"):InvokeServer()
		end)
		if ok and typeof(result) == "table" then
			Hud.Toast(result.message or "", result.ok and "success" or "error")
		else
			Hud.Toast("Sell failed — buy eggs first / claim a nest", "error")
		end
	end)

	-- Lockdown quick button
	local lockBtn = Instance.new("TextButton")
	lockBtn.AnchorPoint = Vector2.new(1, 1)
	lockBtn.Position = UDim2.new(1, -12, 1, -70)
	lockBtn.Size = UDim2.new(0, 110, 0, 44)
	lockBtn.BackgroundColor3 = Color3.fromRGB(30, 80, 120)
	lockBtn.Font = Enum.Font.GothamBlack
	lockBtn.TextScaled = true
	lockBtn.TextColor3 = Color3.fromRGB(180, 240, 255)
	lockBtn.Text = "LOCKDOWN"
	lockBtn.Active = true
	lockBtn.Parent = gui
	Instance.new("UICorner", lockBtn).CornerRadius = UDim.new(0, 10)
	lockBtn.MouseButton1Click:Connect(function()
		local ok, result = pcall(function()
			return Remotes.Function("Lockdown"):InvokeServer()
		end)
		if ok and result then
			Hud.Toast(result.message or (result.ok and "Locked" or "Failed"), result.ok and "success" or "error")
		end
	end)

	setPhaseVisual()

	Remotes.Event("CycleChanged").OnClientEvent:Connect(function(snapshot)
		if typeof(snapshot) ~= "table" then
			return
		end
		phase = snapshot.phase or phase
		endsAt = snapshot.endsAt or endsAt
		setPhaseVisual()
	end)

	Remotes.Event("PhaseFlash").OnClientEvent:Connect(function(newPhase)
		phase = newPhase
		setPhaseVisual()
		flashFrame.BackgroundTransparency = 0.4
		flashFrame.BackgroundColor3 = if newPhase == GameInfo.Phases.Night
			then Color3.fromRGB(80, 20, 120)
			else Color3.fromRGB(255, 210, 80)
		TweenService:Create(flashFrame, TweenInfo.new(0.85), { BackgroundTransparency = 1 }):Play()
	end)

	Remotes.Event("Notify").OnClientEvent:Connect(function(payload)
		if typeof(payload) == "table" and payload.text then
			Hud.Toast(tostring(payload.text), payload.kind)
		end
	end)

	Remotes.Event("Announcement").OnClientEvent:Connect(function(payload)
		if typeof(payload) ~= "table" or not payload.text then
			return
		end
		announceLabel.Text = tostring(payload.text)
		announceLabel.TextTransparency = 0
		task.delay(3.5, function()
			TweenService:Create(announceLabel, TweenInfo.new(0.6), { TextTransparency = 1 }):Play()
		end)
	end)

	Remotes.Event("EventChanged").OnClientEvent:Connect(function(payload)
		if typeof(payload) == "table" and payload.name then
			eventLabel.Text = "Event: " .. payload.name
		else
			eventLabel.Text = ""
		end
	end)

	Remotes.Event("ProfileSync").OnClientEvent:Connect(applyProfile)

	Remotes.Event("CarryChanged").OnClientEvent:Connect(function(payload)
		if typeof(payload) == "table" and payload.carrying then
			carryLabel.Visible = true
			carryLabel.Text = "CARRYING STOLEN EGG — RUN HOME"
		else
			carryLabel.Visible = false
		end
	end)

	Remotes.Event("TutorialStep").OnClientEvent:Connect(function(step)
		if typeof(step) == "table" and step.text then
			Hud.Toast(step.text, "info")
		end
	end)

	task.spawn(function()
		while gui.Parent do
			timerLabel.Text = "Time left: " .. formatTime(endsAt - workspace:GetServerTimeNow())
			task.wait(0.2)
		end
	end)

	task.spawn(function()
		local ok, state = pcall(function()
			return Remotes.Function("GetState"):InvokeServer()
		end)
		if ok and typeof(state) == "table" then
			if state.cycle then
				phase = state.cycle.phase or phase
				endsAt = state.cycle.endsAt or endsAt
				setPhaseVisual()
			end
			if state.profile then
				applyProfile(state.profile)
			end
			if state.event then
				eventLabel.Text = "Event: " .. (state.event.name or "")
			end
		end
	end)

	-- Touch-friendly: close panels on escape / B
	UserInputService.InputBegan:Connect(function(input, gp)
		if gp then
			return
		end
		if input.KeyCode == Enum.KeyCode.ButtonB or input.KeyCode == Enum.KeyCode.Escape then
			Hud.CloseAllPanels()
		end
	end)
end

return Hud
