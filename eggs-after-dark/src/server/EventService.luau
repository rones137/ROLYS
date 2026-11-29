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
local eventParts: { Instance } = {}
local kingRunning = false
local freezeRunning = false
local dragonDanger = false

function EventService.GetActiveNightEvent()
	return activeEvent
end

function EventService.IsDragonAwake(): boolean
	return dragonDanger
end

local function clearEventParts()
	for _, p in eventParts do
		if p and p.Parent then
			p:Destroy()
		end
	end
	table.clear(eventParts)
end

local function clearGolden()
	if goldenEgg then
		goldenEgg:Destroy()
		goldenEgg = nil
	end
end

local function arenaCenter(): Vector3
	return Vector3.new(-225, 4, 220)
end

local function track(inst: Instance)
	table.insert(eventParts, inst)
	return inst
end

local function spawnClaimEgg(parent: Instance, cf: CFrame, rarity: string, mutation: string, value: number, name: string, promptName: string)
	local model = EggModelFactory.Create(rarity, mutation, value)
	model.Name = name
	model:PivotTo(cf)
	model.Parent = parent
	track(model)
	local body = model.PrimaryPart
	if body then
		local prompt = Instance.new("ProximityPrompt")
		prompt.Name = promptName
		prompt.ActionText = "Claim"
		prompt.HoldDuration = 0.5
		prompt.MaxActivationDistance = 12
		prompt.RequiresLineOfSight = false
		prompt.Parent = body
	end
	return model
end

local function spawnGoldenEgg(atArena: boolean?)
	clearGolden()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local parent = world and world:FindFirstChild("InteractiveObjects") or world
	if not parent then
		return
	end
	local cf
	if atArena then
		cf = CFrame.new(arenaCenter() + Vector3.new(0, 3, 0))
	else
		local spot = world and world:FindFirstChild("GoldenEggSpot", true)
		cf = if spot and spot:IsA("BasePart") then spot.CFrame * CFrame.new(0, 3, 0) else CFrame.new(0, 5, 0)
	end
	goldenEgg = spawnClaimEgg(parent, cf, "Divine", "Golden", 150000, "EventGoldenEgg", "ClaimGoldenPrompt")
	Remotes.Event("Announcement"):FireAllClients({
		kind = "event",
		text = if atArena then "GOLDEN EGG in the ARENA!" else "A GOLDEN EGG appeared in the plaza!",
	})
end

local function spawnEggRain(arena: boolean?)
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local folder = world and world:FindFirstChild("InteractiveObjects")
	if not folder then
		return
	end
	local origin = if arena then arenaCenter() else Vector3.new(0, 4, 0)
	for i = 1, 10 do
		local x = origin.X + math.random(-45, 45)
		local z = origin.Z + math.random(-45, 45)
		spawnClaimEgg(folder, CFrame.new(x, origin.Y, z), "Rare", "Normal", 120, "RainEgg", "ClaimRainPrompt")
	end
end

local function spawnMeteorEggs()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local folder = world and world:FindFirstChild("InteractiveObjects")
	if not folder then
		return
	end
	local origin = arenaCenter()
	for i = 1, 5 do
		local offset = Vector3.new(math.random(-35, 35), 0, math.random(-35, 35))
		local crater = Instance.new("Part")
		crater.Name = "MeteorCrater"
		crater.Anchored = true
		crater.Size = Vector3.new(8, 1, 8)
		crater.CFrame = CFrame.new(origin + offset)
		crater.Color = Color3.fromRGB(40, 30, 30)
		crater.Material = Enum.Material.Basalt
		crater.Parent = folder
		track(crater)
		spawnClaimEgg(folder, CFrame.new(origin + offset + Vector3.new(0, 3, 0)), "Epic", "Normal", 280, "MeteorEgg", "ClaimRainPrompt")
	end
end

local function spawnSkyLegendary()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local sky = world and world:FindFirstChild("SkyNest")
	local folder = world and world:FindFirstChild("InteractiveObjects") or sky
	if not folder then
		return
	end
	spawnClaimEgg(folder, CFrame.new(0, 88, -330), "Divine", "Golden", 150000, "SkyLegendaryEgg", "ClaimGoldenPrompt")
	Remotes.Event("Announcement"):FireAllClients({
		kind = "event",
		text = "LEGENDARY EGG at SKY NEST — LAUNCH NORTH!",
	})
	-- Wake dragon visual
	if sky then
		local dragon = sky:FindFirstChild("DragonStatue")
		if dragon then
			for _, p in dragon:GetDescendants() do
				if p:IsA("BasePart") then
					p.Color = Color3.fromRGB(180, 40, 40)
					local light = Instance.new("PointLight")
					light.Brightness = 3
					light.Range = 30
					light.Color = Color3.fromRGB(255, 80, 40)
					light.Parent = p
					track(light)
					break
				end
			end
		end
		-- Open event bridge visual
		local bridge = sky:FindFirstChild("EventBridge")
		if bridge and bridge:IsA("BasePart") then
			bridge.Transparency = 0.2
			bridge.CanCollide = true
		end
	end
end

local function spawnChickenChaos()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local folder = world and world:FindFirstChild("InteractiveObjects")
	if not folder then
		return
	end
	local origin = arenaCenter()
	for i = 1, 4 do
		local chicken = Instance.new("Part")
		chicken.Name = "ChaosChicken"
		chicken.Shape = Enum.PartType.Ball
		chicken.Size = Vector3.new(8, 8, 8)
		chicken.Anchored = true
		chicken.CanCollide = false
		chicken.Color = Color3.fromRGB(255, 220, 80)
		chicken.CFrame = CFrame.new(origin + Vector3.new(math.cos(i) * 20, 5, math.sin(i) * 20))
		chicken.Parent = folder
		track(chicken)
		local bb = Instance.new("BillboardGui")
		bb.Size = UDim2.fromOffset(120, 30)
		bb.StudsOffset = Vector3.new(0, 5, 0)
		bb.Parent = chicken
		local t = Instance.new("TextLabel")
		t.BackgroundTransparency = 1
		t.Size = UDim2.fromScale(1, 1)
		t.Font = Enum.Font.GothamBlack
		t.TextScaled = true
		t.TextColor3 = Color3.fromRGB(255, 180, 40)
		t.Text = "CHICKEN!"
		t.Parent = bb
	end
	-- Simple chase motion
	task.spawn(function()
		local t = 0
		while activeEvent and activeEvent.ChickenChaos do
			t += 0.05
			for i, c in ipairs(eventParts) do
				if c.Name == "ChaosChicken" and c:IsA("BasePart") then
					local a = t * 0.8 + i
					c.CFrame = CFrame.new(origin + Vector3.new(math.cos(a) * 25, 5, math.sin(a) * 25))
					-- Slow nearby players slightly
					for _, player in Players:GetPlayers() do
						local hrp = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
						local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
						if hrp and hum and (hrp.Position - c.Position).Magnitude < 12 then
							hum.WalkSpeed = 10
							task.delay(1, function()
								if hum.Parent then
									hum.WalkSpeed = 16
								end
							end)
						end
					end
				end
			end
			task.wait(0.08)
		end
	end)
end

local function startKingOfNest()
	kingRunning = true
	local origin = arenaCenter()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local folder = world and world:FindFirstChild("InteractiveObjects")
	if folder then
		local zone = Instance.new("Part")
		zone.Name = "KingZone"
		zone.Anchored = true
		zone.CanCollide = false
		zone.Size = Vector3.new(20, 1, 20)
		zone.CFrame = CFrame.new(origin)
		zone.Color = Color3.fromRGB(255, 220, 80)
		zone.Material = Enum.Material.Neon
		zone.Transparency = 0.4
		zone.Parent = folder
		track(zone)
	end
	task.spawn(function()
		while kingRunning and activeEvent and activeEvent.KingOfNest do
			for _, player in Players:GetPlayers() do
				local hrp = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
				if hrp and (Vector3.new(hrp.Position.X, origin.Y, hrp.Position.Z) - origin).Magnitude < 12 then
					PlayerService.AddCash(player, 8)
					Remotes.Event("Notify"):FireClient(player, { kind = "success", text = "King pulse +$8" })
				end
			end
			task.wait(2)
		end
	end)
end

local function startFreezeTag()
	freezeRunning = true
	Remotes.Event("Announcement"):FireAllClients({
		kind = "event",
		text = "FREEZE TAG — touch rivals in the ARENA to freeze them!",
	})
	local origin = arenaCenter()
	task.spawn(function()
		local frozenUntil: { [number]: number } = {}
		while freezeRunning and activeEvent and activeEvent.FreezeTag do
			local now = workspace:GetServerTimeNow()
			local bodies = {}
			for _, player in Players:GetPlayers() do
				local hrp = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
				local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
				if hrp and hum then
					local inArena = (Vector3.new(hrp.Position.X, 0, hrp.Position.Z) - Vector3.new(origin.X, 0, origin.Z)).Magnitude < 55
					if inArena then
						table.insert(bodies, { player = player, hrp = hrp, hum = hum })
					end
					if frozenUntil[player.UserId] and frozenUntil[player.UserId] > now then
						hum.WalkSpeed = 0
					elseif frozenUntil[player.UserId] and frozenUntil[player.UserId] <= now then
						frozenUntil[player.UserId] = nil
						hum.WalkSpeed = 16
					end
				end
			end
			for i = 1, #bodies do
				for j = i + 1, #bodies do
					local a, b = bodies[i], bodies[j]
					if (a.hrp.Position - b.hrp.Position).Magnitude < 5 then
						-- tag the one not recently frozen
						local victim = b
						frozenUntil[victim.player.UserId] = now + 3
						victim.hum.WalkSpeed = 0
						Remotes.Event("Notify"):FireClient(victim.player, { kind = "error", text = "FROZEN 3s!" })
						Remotes.Event("Notify"):FireClient(a.player, { kind = "success", text = "Tagged " .. victim.player.DisplayName })
						PlayerService.AddCash(a.player, 5)
					end
				end
			end
			task.wait(0.35)
		end
		for _, player in Players:GetPlayers() do
			local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
			if hum then
				hum.WalkSpeed = 16
			end
		end
	end)
end

local function startDragonDanger()
	dragonDanger = true
	task.spawn(function()
		while dragonDanger and activeEvent and activeEvent.WakeDragon do
			for _, player in Players:GetPlayers() do
				local hrp = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
				local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
				if hrp and hum then
					-- Sky Nest danger bubble
					if (hrp.Position - Vector3.new(0, 80, -330)).Magnitude < 55 then
						hum.WalkSpeed = 9
						if math.random() < 0.12 then
							hum.Health = math.max(1, hum.Health - 8)
							Remotes.Event("Notify"):FireClient(player, {
								kind = "error",
								text = "The dragon stirs — get out or claim the egg!",
							})
						end
					end
				end
			end
			task.wait(1.5)
		end
		for _, player in Players:GetPlayers() do
			local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
			if hum and hum.WalkSpeed < 16 then
				hum.WalkSpeed = 16
			end
		end
	end)
end

function EventService.StartNightEvent()
	clearEventParts()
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
	-- Update physical plaza bulletin
	do
		local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
		local board = world and world:FindFirstChild("AnnouncementBoard", true)
		if board and board:IsA("BasePart") then
			local bb = board:FindFirstChild("Label")
			local label = bb and bb:FindFirstChildOfClass("TextLabel")
			if label then
				label.Text = "EVENT: " .. activeEvent.DisplayName .. " — " .. activeEvent.Description
				label.TextColor3 = activeEvent.Tint or Color3.fromRGB(255, 200, 120)
			end
		end
	end
	if WorldBuilder and activeEvent.Tint then
		WorldBuilder.ApplyEventTint(activeEvent.Tint, activeEvent.FogDensity)
		if activeEvent.Beam and WorldBuilder.ApplyEventBeam then
			WorldBuilder.ApplyEventBeam(activeEvent.Tint)
		end
	end
	if activeEvent.SpawnGoldenEgg then
		spawnGoldenEgg(false)
	end
	if activeEvent.SpawnArenaGolden then
		task.delay(2, function()
			spawnGoldenEgg(true)
		end)
	end
	if activeEvent.SpawnEggRain then
		spawnEggRain(activeEvent.ArenaCentered == true)
	end
	if activeEvent.SpawnMeteorEggs then
		spawnMeteorEggs()
	end
	if activeEvent.SpawnSkyLegendary then
		spawnSkyLegendary()
	end
	if activeEvent.ChickenChaos then
		spawnChickenChaos()
	end
	if activeEvent.KingOfNest then
		startKingOfNest()
	end
	if activeEvent.FreezeTag then
		startFreezeTag()
	end
	if activeEvent.WakeDragon then
		startDragonDanger()
	end
	if activeEvent.SpeedBoost then
		for _, player in Players:GetPlayers() do
			local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
			if hum then
				hum.WalkSpeed = 16 * activeEvent.SpeedBoost
			end
		end
	end
	for _, player in Players:GetPlayers() do
		PlayerService.BumpStat(player, "EventsJoined", 1)
	end
end

function EventService.EndNightEvent()
	kingRunning = false
	freezeRunning = false
	dragonDanger = false
	clearGolden()
	clearEventParts()
	activeEvent = nil
	Remotes.Event("EventChanged"):FireAllClients({ id = nil })
	if WorldBuilder then
		WorldBuilder.ApplyEventTint(Color3.fromRGB(255, 255, 255), 0.28)
		if WorldBuilder.ApplyEventBeam then
			WorldBuilder.ApplyEventBeam(nil)
		end
	end
	for _, player in Players:GetPlayers() do
		PlayerService.BumpStat(player, "NightsSurvived", 1)
		local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.WalkSpeed = 16
		end
	end
	-- Close sky bridge
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local bridge = world and world:FindFirstChild("EventBridge", true)
	if bridge and bridge:IsA("BasePart") then
		bridge.Transparency = 0.85
		bridge.CanCollide = false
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
				if model == goldenEgg then
					goldenEgg = nil
				end
				model:Destroy()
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
