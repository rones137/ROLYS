local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local Hud = {}

local player = Players.LocalPlayer
local phase = GameInfo.Phases.Day
local endsAt = 0

local gui: ScreenGui
local phaseLabel: TextLabel
local timerLabel: TextLabel
local cashLabel: TextLabel
local eggsLabel: TextLabel
local toastLabel: TextLabel
local flashFrame: Frame

local function formatTime(seconds: number): string
	seconds = math.max(0, math.floor(seconds))
	return string.format("%d:%02d", math.floor(seconds / 60), seconds % 60)
end

local function setPhaseVisual()
	if phase == GameInfo.Phases.Night then
		phaseLabel.Text = "NIGHT — STEAL"
		phaseLabel.TextColor3 = Color3.fromRGB(220, 140, 255)
		timerLabel.TextColor3 = Color3.fromRGB(255, 180, 255)
	else
		phaseLabel.Text = "DAY — HATCH & GROW"
		phaseLabel.TextColor3 = Color3.fromRGB(255, 230, 120)
		timerLabel.TextColor3 = Color3.fromRGB(230, 240, 255)
	end
end

local function toast(text: string, kind: string?)
	toastLabel.Text = text
	if kind == "error" then
		toastLabel.TextColor3 = Color3.fromRGB(255, 120, 120)
	elseif kind == "success" then
		toastLabel.TextColor3 = Color3.fromRGB(120, 255, 170)
	else
		toastLabel.TextColor3 = Color3.fromRGB(230, 230, 255)
	end
	toastLabel.TextTransparency = 0
	task.delay(3, function()
		if toastLabel.Text == text then
			TweenService:Create(toastLabel, TweenInfo.new(0.6), { TextTransparency = 1 }):Play()
		end
	end)
end

local function flashPhase()
	flashFrame.BackgroundTransparency = 0.35
	if phase == GameInfo.Phases.Night then
		flashFrame.BackgroundColor3 = Color3.fromRGB(80, 20, 120)
	else
		flashFrame.BackgroundColor3 = Color3.fromRGB(255, 210, 80)
	end
	TweenService:Create(flashFrame, TweenInfo.new(0.8), { BackgroundTransparency = 1 }):Play()
end

local function bindStats()
	local function hook()
		local stats = player:FindFirstChild("leaderstats")
		if not stats then
			return
		end
		local cash = stats:FindFirstChild("Cash")
		local eggs = stats:FindFirstChild("Eggs")
		local function refresh()
			if cash and cash:IsA("IntValue") then
				cashLabel.Text = "$" .. tostring(cash.Value)
			end
			if eggs and eggs:IsA("IntValue") then
				eggsLabel.Text = "Eggs: " .. tostring(eggs.Value)
			end
		end
		refresh()
		if cash then
			cash:GetPropertyChangedSignal("Value"):Connect(refresh)
		end
		if eggs then
			eggs:GetPropertyChangedSignal("Value"):Connect(refresh)
		end
	end

	if player:FindFirstChild("leaderstats") then
		hook()
	end
	player.ChildAdded:Connect(function(child)
		if child.Name == "leaderstats" then
			task.wait()
			hook()
		end
	end)
end

function Hud.GetGui(): ScreenGui
	return gui
end

function Hud.Toast(text: string, kind: string?)
	toast(text, kind)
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
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	gui.Parent = playerGui

	flashFrame = Instance.new("Frame")
	flashFrame.Name = "Flash"
	flashFrame.Size = UDim2.fromScale(1, 1)
	flashFrame.BackgroundColor3 = Color3.new(0, 0, 0)
	flashFrame.BackgroundTransparency = 1
	flashFrame.BorderSizePixel = 0
	flashFrame.ZIndex = 10
	flashFrame.Parent = gui

	local top = Instance.new("Frame")
	top.Name = "TopBar"
	top.Size = UDim2.new(1, 0, 0, 78)
	top.BackgroundColor3 = Color3.fromRGB(12, 10, 24)
	top.BackgroundTransparency = 0.25
	top.BorderSizePixel = 0
	top.Parent = gui

	local grad = Instance.new("UIGradient")
	grad.Color = ColorSequence.new({
		ColorSequenceKeypoint.new(0, Color3.fromRGB(40, 20, 70)),
		ColorSequenceKeypoint.new(1, Color3.fromRGB(10, 10, 20)),
	})
	grad.Parent = top

	phaseLabel = Instance.new("TextLabel")
	phaseLabel.Name = "Phase"
	phaseLabel.BackgroundTransparency = 1
	phaseLabel.Position = UDim2.new(0, 16, 0, 8)
	phaseLabel.Size = UDim2.new(0.55, 0, 0, 34)
	phaseLabel.Font = Enum.Font.GothamBlack
	phaseLabel.TextXAlignment = Enum.TextXAlignment.Left
	phaseLabel.TextScaled = true
	phaseLabel.Parent = top

	timerLabel = Instance.new("TextLabel")
	timerLabel.Name = "Timer"
	timerLabel.BackgroundTransparency = 1
	timerLabel.Position = UDim2.new(0, 16, 0, 40)
	timerLabel.Size = UDim2.new(0.4, 0, 0, 28)
	timerLabel.Font = Enum.Font.GothamBold
	timerLabel.TextXAlignment = Enum.TextXAlignment.Left
	timerLabel.TextScaled = true
	timerLabel.Text = "0:00"
	timerLabel.Parent = top

	cashLabel = Instance.new("TextLabel")
	cashLabel.Name = "Cash"
	cashLabel.BackgroundTransparency = 1
	cashLabel.AnchorPoint = Vector2.new(1, 0)
	cashLabel.Position = UDim2.new(1, -16, 0, 8)
	cashLabel.Size = UDim2.new(0.3, 0, 0, 34)
	cashLabel.Font = Enum.Font.GothamBlack
	cashLabel.TextXAlignment = Enum.TextXAlignment.Right
	cashLabel.TextColor3 = Color3.fromRGB(120, 255, 170)
	cashLabel.TextScaled = true
	cashLabel.Text = "$0"
	cashLabel.Parent = top

	eggsLabel = Instance.new("TextLabel")
	eggsLabel.Name = "Eggs"
	eggsLabel.BackgroundTransparency = 1
	eggsLabel.AnchorPoint = Vector2.new(1, 0)
	eggsLabel.Position = UDim2.new(1, -16, 0, 40)
	eggsLabel.Size = UDim2.new(0.3, 0, 0, 28)
	eggsLabel.Font = Enum.Font.GothamBold
	eggsLabel.TextXAlignment = Enum.TextXAlignment.Right
	eggsLabel.TextColor3 = Color3.fromRGB(200, 210, 255)
	eggsLabel.TextScaled = true
	eggsLabel.Text = "Eggs: 0"
	eggsLabel.Parent = top

	local title = Instance.new("TextLabel")
	title.BackgroundTransparency = 1
	title.AnchorPoint = Vector2.new(0.5, 0)
	title.Position = UDim2.new(0.5, 0, 0, 10)
	title.Size = UDim2.new(0.3, 0, 0, 28)
	title.Font = Enum.Font.GothamBold
	title.TextScaled = true
	title.TextColor3 = Color3.fromRGB(255, 230, 140)
	title.Text = GameInfo.Name
	title.Parent = top

	toastLabel = Instance.new("TextLabel")
	toastLabel.Name = "Toast"
	toastLabel.AnchorPoint = Vector2.new(0.5, 0)
	toastLabel.Position = UDim2.new(0.5, 0, 0, 96)
	toastLabel.Size = UDim2.new(0.7, 0, 0, 36)
	toastLabel.BackgroundColor3 = Color3.fromRGB(10, 10, 20)
	toastLabel.BackgroundTransparency = 0.35
	toastLabel.Font = Enum.Font.GothamBold
	toastLabel.TextScaled = true
	toastLabel.TextTransparency = 1
	toastLabel.Text = ""
	toastLabel.Parent = gui

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 8)
	corner.Parent = toastLabel

	setPhaseVisual()
	bindStats()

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
		flashPhase()
		if newPhase == GameInfo.Phases.Night then
			toast("NIGHT FALLS — STEAL NOW", "error")
		else
			toast("SUNRISE — hatch, grow, sell", "success")
		end
	end)

	Remotes.Event("Notify").OnClientEvent:Connect(function(payload)
		if typeof(payload) == "table" and payload.text then
			toast(tostring(payload.text), payload.kind)
		elseif typeof(payload) == "string" then
			toast(payload)
		end
	end)

	task.spawn(function()
		while gui.Parent do
			local left = endsAt - workspace:GetServerTimeNow()
			timerLabel.Text = "Time left: " .. formatTime(left)
			task.wait(0.2)
		end
	end)

	-- Pull initial state
	task.spawn(function()
		local ok, state = pcall(function()
			return Remotes.Function("GetState"):InvokeServer()
		end)
		if ok and typeof(state) == "table" and state.cycle then
			phase = state.cycle.phase or phase
			endsAt = state.cycle.endsAt or endsAt
			setPhaseVisual()
		end
	end)
end

return Hud
