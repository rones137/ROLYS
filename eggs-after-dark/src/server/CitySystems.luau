-- Living city systems: countdown/leaderboard boards, NPCs, cash pads,
-- Sky Nest glider/portal, harbor eggs, BM ambush, sewer night spawns.

local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local EggModelFactory = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("EggModelFactory"))
local MapUtil = require(script.Parent.MapUtil)

local CitySystems = {}

local CycleService
local PlayerService
local PlotService
local EggService
local LeaderboardService
local running = false
local nightSpawned: { Instance } = {}

local function world(): Folder?
	return Workspace:FindFirstChild("EggsAfterDarkWorld") :: Folder?
end

local function setBillboardText(adornee: Instance?, text: string, color: Color3?)
	if not adornee then
		return
	end
	local part = if adornee:IsA("BasePart") then adornee else adornee:FindFirstChildWhichIsA("BasePart")
	if not part then
		return
	end
	local bb = part:FindFirstChild("Label")
	local label = bb and bb:FindFirstChildOfClass("TextLabel")
	if label then
		label.Text = text
		if color then
			label.TextColor3 = color
		end
	end
end

----------------------------------------------------------------
-- Sky Nest access: glider shop + night portal
----------------------------------------------------------------
local function buildSkyAccess(w: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "SkyAccess"
	folder.Parent = w

	-- Glider pad near launch
	local gliderPad = MapUtil.Part({
		Name = "GliderPad",
		Parent = folder,
		Size = Vector3.new(12, 1.2, 12),
		CFrame = CFrame.new(25, 1.5, -275),
		Color = Color3.fromRGB(80, 180, 255),
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(gliderPad, "RENT GLIDER — $50", Color3.fromRGB(120, 220, 255), 3, 32)
	MapUtil.Prompt(gliderPad, "RentGlider", "Rent Glider", "Sky Access", 14)

	-- Night portal
	local portal = MapUtil.Part({
		Name = "NightPortal",
		Parent = folder,
		Size = Vector3.new(8, 14, 1.5),
		CFrame = CFrame.new(-25, 8, -275),
		Color = Color3.fromRGB(160, 80, 255),
		Material = Enum.Material.ForceField,
		CanCollide = false,
		Transparency = 0.5,
	})
	portal:SetAttribute("NightOnly", true)
	MapUtil.Label(portal, "NIGHT PORTAL → SKY NEST", Color3.fromRGB(200, 140, 255), 8, 36)
	local p = MapUtil.Prompt(portal, "SkyPortal", "Enter Portal", "Sky Nest", 14)
	p.Enabled = false

	-- City map kiosk at plaza
	local kiosk = MapUtil.Part({
		Name = "CityMapKiosk",
		Parent = folder,
		Size = Vector3.new(10, 8, 1),
		CFrame = CFrame.new(35, 5, 35),
		Color = Color3.fromRGB(30, 35, 55),
		CanCollide = true,
	})
	MapUtil.Label(
		kiosk,
		"MAP: Shop N | Lab E | Museum W | Market S\nForest NW | Harbor SE | Caverns NE | Arena SW | Sky N",
		Color3.fromRGB(180, 220, 255),
		5,
		48
	)

	-- Street life: vending machines + egg trash bins near plaza
	for i, pos in {
		Vector3.new(55, 2.5, -40),
		Vector3.new(-55, 2.5, 40),
		Vector3.new(40, 2.5, 55),
	} do
		local vend = MapUtil.Part({
			Name = "VendingMachine",
			Parent = folder,
			Size = Vector3.new(3, 5, 2),
			CFrame = CFrame.new(pos),
			Color = Color3.fromRGB(40, 90, 120),
			Material = Enum.Material.Metal,
			CanCollide = true,
		})
		MapUtil.Label(vend, "EGG SODA", Color3.fromRGB(80, 220, 255), 3, 24)
		MapUtil.Part({
			Name = "EggTrashBin",
			Parent = folder,
			Size = Vector3.new(2.2, 2.8, 2.2),
			CFrame = CFrame.new(pos + Vector3.new(4, -0.5, 0)),
			Color = Color3.fromRGB(60, 70, 50),
			CanCollide = true,
		})
	end
end

----------------------------------------------------------------
-- Wandering day NPCs
----------------------------------------------------------------
local function buildNpcs(w: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "CityNPCs"
	folder.Parent = w
	local routes = {
		{ Name = "Tourist", Color = Color3.fromRGB(100, 180, 220), Path = {
			Vector3.new(20, 3, 20),
			Vector3.new(-20, 3, 20),
			Vector3.new(-20, 3, -20),
			Vector3.new(20, 3, -20),
		} },
		{ Name = "EggFan", Color = Color3.fromRGB(255, 180, 100), Path = {
			Vector3.new(0, 3, -60),
			Vector3.new(40, 3, 0),
			Vector3.new(0, 3, 60),
			Vector3.new(-40, 3, 0),
		} },
		{ Name = "Courier", Color = Color3.fromRGB(120, 220, 140), Path = {
			Vector3.new(80, 3, 0),
			Vector3.new(0, 3, 80),
			Vector3.new(-80, 3, 0),
			Vector3.new(0, 3, -80),
		} },
	}
	for _, route in routes do
		local model = Instance.new("Model")
		model.Name = route.Name
		model.Parent = folder
		local torso = MapUtil.Part({
			Name = "Torso",
			Parent = model,
			Size = Vector3.new(2, 2.2, 1.2),
			CFrame = CFrame.new(route.Path[1]),
			Color = route.Color,
			CanCollide = false,
		})
		MapUtil.Part({
			Name = "Head",
			Parent = model,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(1.4, 1.4, 1.4),
			CFrame = CFrame.new(route.Path[1] + Vector3.new(0, 1.8, 0)),
			Color = Color3.fromRGB(255, 220, 190),
			CanCollide = false,
		})
		MapUtil.Label(torso, route.Name, Color3.fromRGB(255, 255, 255), 3, 24)
		model:SetAttribute("Waypoint", 1)
		task.spawn(function()
			local idx = 1
			while model.Parent do
				local isNight = CycleService and CycleService.IsNight()
				for _, p in model:GetDescendants() do
					if p:IsA("BasePart") then
						p.Transparency = if isNight then 0.7 else 0
					end
				end
				idx = idx % #route.Path + 1
				local target = route.Path[idx]
				local t = torso
				local head = model:FindFirstChild("Head")
				if t and t:IsA("BasePart") then
					local goal = CFrame.new(target)
					TweenService:Create(t, TweenInfo.new(4, Enum.EasingStyle.Linear), { CFrame = goal }):Play()
					if head and head:IsA("BasePart") then
						TweenService:Create(head, TweenInfo.new(4, Enum.EasingStyle.Linear), {
							CFrame = goal * CFrame.new(0, 1.8, 0),
						}):Play()
					end
				end
				task.wait(4.1)
			end
		end)
	end
end

----------------------------------------------------------------
-- Wind flags / animated neon signs
----------------------------------------------------------------
local function animateDecor(w: Folder)
	task.spawn(function()
		local t = 0
		while w.Parent do
			t += 0.05
			for _, d in w:GetDescendants() do
				if d.Name == "Flag" and d:IsA("BasePart") then
					d.CFrame = d.CFrame * CFrame.Angles(0, 0, math.sin(t + d.Position.X) * 0.01)
				elseif d.Name == "AlleySign" and d:IsA("BasePart") then
					d.Transparency = 0.15 + math.abs(math.sin(t * 2 + d.Position.Z)) * 0.25
				end
			end
			task.wait(0.08)
		end
	end)
end

----------------------------------------------------------------
-- Cash collector pads on plots
----------------------------------------------------------------
local function wireCashCollectors(w: Folder)
	local plots = w:FindFirstChild("Plots")
	if not plots then
		return
	end
	for _, plot in plots:GetChildren() do
		local cash = plot:FindFirstChild("CashCollector")
		if cash and cash:IsA("BasePart") and not cash:FindFirstChildOfClass("ProximityPrompt") then
			local prompt = Instance.new("ProximityPrompt")
			prompt.Name = "CollectCash"
			prompt.ActionText = "Collect Passive"
			prompt.ObjectText = "Cash Machine"
			prompt.HoldDuration = 0.2
			prompt.MaxActivationDistance = 12
			prompt.RequiresLineOfSight = false
			prompt.Parent = cash
		end
	end
end

----------------------------------------------------------------
-- Black Market ambush zone (night)
----------------------------------------------------------------
local function ambushLoop()
	task.spawn(function()
		while running do
			if CycleService and CycleService.IsNight() then
				for _, player in Players:GetPlayers() do
					local hrp = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
					local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
					if hrp and hum then
						-- Neon district / BM alley danger
						local pos = hrp.Position
						local nearAlley = (Vector3.new(pos.X, 0, pos.Z) - Vector3.new(130, 0, 25)).Magnitude < 28
						if nearAlley then
							hum.WalkSpeed = math.min(hum.WalkSpeed, 11)
							if math.random() < 0.08 then
								Remotes.Event("Notify"):FireClient(player, {
									kind = "error",
									text = "Ambush shadows near the Black Market!",
								})
							end
						end
					end
				end
			end
			task.wait(1.2)
		end
	end)
end

----------------------------------------------------------------
-- Harbor ocean eggs + sewer night spawns
----------------------------------------------------------------
local function clearNightSpawns()
	for _, inst in nightSpawned do
		if inst and inst.Parent then
			inst:Destroy()
		end
	end
	table.clear(nightSpawned)
end

local function spawnNightExplorationEggs()
	clearNightSpawns()
	local w = world()
	if not w then
		return
	end
	local folder = w:FindFirstChild("InteractiveObjects") or w
	-- Harbor fishing eggs
	for i = 1, 3 do
		local model = EggModelFactory.Create("Rare", "Normal", 110)
		model.Name = "OceanEgg"
		model:PivotTo(CFrame.new(300 + i * 8, 4, 280 + i * 5))
		model.Parent = folder
		local body = model.PrimaryPart
		if body then
			local prompt = Instance.new("ProximityPrompt")
			prompt.Name = "ClaimRainPrompt"
			prompt.ActionText = "Reel In"
			prompt.HoldDuration = 0.5
			prompt.MaxActivationDistance = 12
			prompt.Parent = body
		end
		table.insert(nightSpawned, model)
	end
	-- Mysterious night ship eggs (harbor vessel arrives with cargo)
	for i = 1, 2 do
		local model = EggModelFactory.Create("Epic", "Golden", 320)
		model.Name = "ShipCargoEgg"
		model:PivotTo(CFrame.new(355 + i * 6, 8, 275))
		model.Parent = folder
		local body = model.PrimaryPart
		if body then
			local prompt = Instance.new("ProximityPrompt")
			prompt.Name = "ClaimRainPrompt"
			prompt.ActionText = "Loot Ship"
			prompt.HoldDuration = 0.7
			prompt.MaxActivationDistance = 14
			prompt.Parent = body
		end
		table.insert(nightSpawned, model)
	end
	-- Sewer secret eggs
	for i = 1, 2 do
		local model = EggModelFactory.Create("Epic", "Normal", 260)
		model.Name = "SewerSecretEgg"
		model:PivotTo(CFrame.new(-20 + i * 25, -16, 10))
		model.Parent = folder
		local body = model.PrimaryPart
		if body then
			local prompt = Instance.new("ProximityPrompt")
			prompt.Name = "ClaimRainPrompt"
			prompt.ActionText = "Loot"
			prompt.HoldDuration = 0.6
			prompt.MaxActivationDistance = 10
			prompt.Parent = body
		end
		table.insert(nightSpawned, model)
	end
end

----------------------------------------------------------------
-- Live boards
----------------------------------------------------------------
local function updateBoards()
	local w = world()
	if not w then
		return
	end
	local countdown = w:FindFirstChild("EventCountdown", true)
	if countdown and CycleService then
		local snap = CycleService.GetSnapshot()
		local left = math.max(0, math.floor((snap.endsAt or 0) - workspace:GetServerTimeNow()))
		local mins = math.floor(left / 60)
		local secs = left % 60
		local phase = snap.phase or "Day"
		local text = if phase == GameInfo.Phases.Night
			then string.format("NIGHT HEIST — %d:%02d LEFT", mins, secs)
			else string.format("NEXT NIGHT IN %d:%02d", mins, secs)
		setBillboardText(countdown, text, if phase == GameInfo.Phases.Night then Color3.fromRGB(255, 100, 200) else Color3.fromRGB(120, 220, 255))
	end

	local board = w:FindFirstChild("LeaderboardBoard", true)
	if board and LeaderboardService then
		local ok, data = pcall(function()
			return LeaderboardService.GetCached and LeaderboardService.GetCached("Cash") or nil
		end)
		local lines = { "TOP NESTERS" }
		if ok and typeof(data) == "table" then
			for i, row in data do
				if i <= 5 then
					table.insert(lines, string.format("%d. %s  $%s", i, tostring(row.Name or "?"), tostring(row.Value or 0)))
				end
			end
		else
			-- live players fallback
			local ranked = {}
			for _, player in Players:GetPlayers() do
				local profile = PlayerService.GetProfile(player)
				table.insert(ranked, { Name = player.DisplayName, Value = profile and profile.Cash or 0 })
			end
			table.sort(ranked, function(a, b)
				return a.Value > b.Value
			end)
			for i, row in ranked do
				if i <= 5 then
					table.insert(lines, string.format("%d. %s  $%d", i, row.Name, row.Value))
				end
			end
		end
		setBillboardText(board, table.concat(lines, "\n"), Color3.fromRGB(255, 200, 70))
	end
end

function CitySystems.OnPhase(phase: string)
	if phase == GameInfo.Phases.Night then
		spawnNightExplorationEggs()
		local w = world()
		local portal = w and w:FindFirstChild("NightPortal", true)
		if portal then
			local prompt = portal:FindFirstChildOfClass("ProximityPrompt")
			if prompt then
				prompt.Enabled = true
			end
			if portal:IsA("BasePart") then
				portal.Transparency = 0.15
			end
		end
	else
		clearNightSpawns()
		local w = world()
		local portal = w and w:FindFirstChild("NightPortal", true)
		if portal then
			local prompt = portal:FindFirstChildOfClass("ProximityPrompt")
			if prompt then
				prompt.Enabled = false
			end
			if portal:IsA("BasePart") then
				portal.Transparency = 0.55
			end
		end
	end
end

function CitySystems.Init(deps)
	CycleService = deps.CycleService
	PlayerService = deps.PlayerService
	PlotService = deps.PlotService
	EggService = deps.EggService
	LeaderboardService = deps.LeaderboardService
	if running then
		return
	end
	running = true

	local w = world()
	if w then
		buildSkyAccess(w)
		buildNpcs(w)
		wireCashCollectors(w)
		animateDecor(w)
	end

	CycleService.OnPhaseChanged(CitySystems.OnPhase)
	if CycleService.IsNight() then
		CitySystems.OnPhase(GameInfo.Phases.Night)
	end

	ambushLoop()

	task.spawn(function()
		while running do
			updateBoards()
			task.wait(1)
		end
	end)

	local ProximityPromptService = game:GetService("ProximityPromptService")
	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name == "RentGlider" then
			if not PlayerService.SpendCash(player, 50) then
				Remotes.Event("Notify"):FireClient(player, { kind = "error", text = "Need $50 for glider" })
				return
			end
			local char = player.Character
			local hrp = char and char:FindFirstChild("HumanoidRootPart")
			local hum = char and char:FindFirstChildOfClass("Humanoid")
			if hrp and hum then
				hum.WalkSpeed = 28
				hrp.CFrame = CFrame.new(0, 90, -330)
				Remotes.Event("Notify"):FireClient(player, { kind = "success", text = "Glider launch! Speed boost 20s" })
				task.delay(20, function()
					if hum.Parent then
						hum.WalkSpeed = 16
					end
				end)
			end
		elseif prompt.Name == "SkyPortal" then
			if not CycleService.IsNight() then
				Remotes.Event("Notify"):FireClient(player, { kind = "error", text = "Portal opens at night" })
				return
			end
			local hrp = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
			if hrp and hrp:IsA("BasePart") then
				hrp.CFrame = CFrame.new(0, 86, -330)
			end
		elseif prompt.Name == "CollectCash" then
			-- Instant small nest bonus + sell prompt reminder
			PlayerService.AddCash(player, 15)
			Remotes.Event("Notify"):FireClient(player, {
				kind = "success",
				text = "+$15 nest collection (sell eggs from SHOP for big cash)",
			})
		end
	end)
end

return CitySystems
