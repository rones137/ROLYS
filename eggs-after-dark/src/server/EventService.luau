local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local EventsConfig = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("EventsConfig"))
local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local EggModelFactory = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("EggModelFactory"))

local EventService = {}

local CycleService
local WorldBuilder
local PlayerService
local activeEvent = nil
local goldenEgg = nil

function EventService.GetActiveNightEvent()
	return activeEvent
end

local function clearGolden()
	if goldenEgg then
		goldenEgg:Destroy()
		goldenEgg = nil
	end
end

local function spawnGoldenEgg()
	clearGolden()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local spot = world and world:FindFirstChild("GoldenEggSpot", true)
	local parent = world and world:FindFirstChild("InteractiveObjects") or world
	if not parent then
		return
	end
	local cf = if spot and spot:IsA("BasePart") then spot.CFrame * CFrame.new(0, 3, 0) else CFrame.new(0, 5, 0)
	local model = EggModelFactory.Create("Mythic", "Golden", 5000)
	model.Name = "EventGoldenEgg"
	model:PivotTo(cf)
	model.Parent = parent
	local body = model.PrimaryPart
	if body then
		local prompt = Instance.new("ProximityPrompt")
		prompt.Name = "ClaimGoldenPrompt"
		prompt.ActionText = "Claim Golden Egg"
		prompt.HoldDuration = 1.5
		prompt.MaxActivationDistance = 12
		prompt.RequiresLineOfSight = false
		prompt.Parent = body
	end
	goldenEgg = model
	Remotes.Event("Announcement"):FireAllClients({
		kind = "event",
		text = "A GOLDEN EGG appeared in the plaza!",
	})
end

local function spawnEggRain()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local folder = world and world:FindFirstChild("InteractiveObjects")
	if not folder then
		return
	end
	for i = 1, 8 do
		local x = math.random(-40, 40)
		local z = math.random(-40, 40)
		local model = EggModelFactory.Create("Rare", "Normal", 120)
		model.Name = "RainEgg"
		model:PivotTo(CFrame.new(x, 4, z))
		model.Parent = folder
		local body = model.PrimaryPart
		if body then
			local prompt = Instance.new("ProximityPrompt")
			prompt.Name = "ClaimRainPrompt"
			prompt.ActionText = "Grab"
			prompt.HoldDuration = 0.4
			prompt.MaxActivationDistance = 10
			prompt.Parent = body
		end
		task.delay(GameInfo.NightLengthSeconds, function()
			if model.Parent then
				model:Destroy()
			end
		end)
	end
end

function EventService.StartNightEvent()
	activeEvent = EventsConfig.RollNightEvent()
	Remotes.Event("EventChanged"):FireAllClients({
		id = activeEvent.Id,
		name = activeEvent.DisplayName,
		description = activeEvent.Description,
	})
	Remotes.Event("Announcement"):FireAllClients({
		kind = "event",
		text = activeEvent.DisplayName .. " — " .. activeEvent.Description,
	})
	if WorldBuilder and activeEvent.Tint then
		WorldBuilder.ApplyEventTint(activeEvent.Tint, activeEvent.FogDensity)
	end
	if activeEvent.SpawnGoldenEgg then
		spawnGoldenEgg()
	end
	if activeEvent.SpawnEggRain then
		spawnEggRain()
	end
	for _, player in Players:GetPlayers() do
		PlayerService.BumpStat(player, "EventsJoined", 1)
	end
end

function EventService.EndNightEvent()
	clearGolden()
	activeEvent = nil
	Remotes.Event("EventChanged"):FireAllClients({ id = nil })
	if WorldBuilder then
		WorldBuilder.ApplyEventTint(Color3.fromRGB(255, 255, 255), 0.28)
	end
	for _, player in Players:GetPlayers() do
		PlayerService.BumpStat(player, "NightsSurvived", 1)
	end
end

function EventService.Init(deps)
	CycleService = deps.CycleService
	WorldBuilder = deps.WorldBuilder
	PlayerService = deps.PlayerService

	CycleService.OnPhaseChanged(function(phase)
		if phase == GameInfo.Phases.Night then
			EventService.StartNightEvent()
		else
			EventService.EndNightEvent()
		end
	end)

	local ProximityPromptService = game:GetService("ProximityPromptService")
	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name == "ClaimGoldenPrompt" or prompt.Name == "ClaimRainPrompt" then
			local body = prompt.Parent
			local model = body and body.Parent
			if model and model:IsA("Model") then
				local rarity = model:GetAttribute("Rarity") or "Rare"
				local mutation = model:GetAttribute("Mutation") or "Normal"
				local value = model:GetAttribute("Value") or 100
				model:Destroy()
				if model == goldenEgg then
					goldenEgg = nil
				end
				local EggService = require(script.Parent:WaitForChild("EggService"))
				local PlotService = require(script.Parent:WaitForChild("PlotService"))
				local plot = PlotService.GetPlot(player)
				if plot then
					EggService.PlaceEggData(plot, {
						rarity = rarity,
						mutation = mutation,
						value = value,
					})
					Remotes.Event("Notify"):FireClient(player, {
						kind = "success",
						text = "Claimed event egg!",
					})
					PlayerService.AddXP(player, 30)
				else
					PlayerService.AddCash(player, value)
				end
			end
		end
	end)
end

return EventService
