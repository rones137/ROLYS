--[[
	Physical world eggs at nests + districts. Server-authoritative collect.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")
local ProximityPromptService = game:GetService("ProximityPromptService")
local TweenService = game:GetService("TweenService")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local EggModelFactory = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("EggModelFactory"))
local Architect = require(script.Parent.Architect)
local MapUtil = require(script.Parent.MapUtil)

local WorldEggService = {}

local PlayerService
local EggService
local PlotService
local DataService

local FOLDER_NAME = "WorldEggs"
local RESPAWN_SECONDS = 45
local active: { [Model]: boolean } = {}

local SPAWN_DEFS = {
	-- Nest showcase eggs (visual + collectible starter)
	{ Kind = "Nest", Rarity = "Common", X = 0, Z = -300, Offset = Vector3.new(12, 3, 0) },
	{ Kind = "Nest", Rarity = "Uncommon", X = 212, Z = -212, Offset = Vector3.new(12, 3, 0) },
	{ Kind = "Nest", Rarity = "Rare", X = 300, Z = 0, Offset = Vector3.new(12, 3, 0) },
	{ Kind = "Nest", Rarity = "Epic", X = 212, Z = 212, Offset = Vector3.new(12, 3, 0) },
	{ Kind = "Nest", Rarity = "Legendary", X = 0, Z = 300, Offset = Vector3.new(12, 3, 0) },
	{ Kind = "Nest", Rarity = "Mythic", X = -212, Z = 212, Offset = Vector3.new(12, 3, 0) },
	{ Kind = "Nest", Rarity = "Common", X = -300, Z = 0, Offset = Vector3.new(12, 3, 0) },
	{ Kind = "Nest", Rarity = "Uncommon", X = -212, Z = -212, Offset = Vector3.new(12, 3, 0) },
	-- District eggs
	{ Kind = "Forest", Rarity = "Uncommon", X = -450, Z = -350, Offset = Vector3.new(20, 3, 10) },
	{ Kind = "Forest", Rarity = "Rare", X = -470, Z = -330, Offset = Vector3.new(0, 3, 0) },
	{ Kind = "Harbor", Rarity = "Rare", X = 450, Z = 350, Offset = Vector3.new(-15, 3, 10) },
	{ Kind = "Harbor", Rarity = "Epic", X = 470, Z = 360, Offset = Vector3.new(0, 3, 0) },
	{ Kind = "Crystal", Rarity = "Epic", X = 450, Z = -350, Offset = Vector3.new(-20, 3, 0) },
	{ Kind = "Crystal", Rarity = "Legendary", X = 430, Z = -370, Offset = Vector3.new(0, 3, 0) },
	{ Kind = "Arena", Rarity = "Rare", X = -450, Z = 350, Offset = Vector3.new(15, 3, 0) },
	{ Kind = "Sky", Rarity = "Mythic", X = 0, Z = -500, Offset = Vector3.new(0, 212, 0) },
	{ Kind = "Golden", Rarity = "Legendary", X = -40, Z = -140, Offset = Vector3.new(0, 3, 0) },
	{ Kind = "Shadow", Rarity = "Epic", X = 250, Z = 100, Offset = Vector3.new(10, 3, 5) },
}

local function folder(): Folder
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	assert(world, "world missing")
	local f = world:FindFirstChild(FOLDER_NAME)
	if not f then
		f = Instance.new("Folder")
		f.Name = FOLDER_NAME
		f.Parent = world
	end
	return f :: Folder
end

local function spawnOne(def, parent: Folder): Model?
	local rarity = GameInfo.GetRarity(def.Rarity)
	if not rarity then
		return nil
	end
	local pos = Vector3.new(def.X, 0, def.Z) + def.Offset
	local cf = CFrame.new(pos)
	local model
	local ok, err = pcall(function()
		model = EggModelFactory.Create(def.Rarity, if def.Kind == "Golden" then "Golden" elseif def.Kind == "Shadow" then "Void" else "Normal")
	end)
	if not ok or not model then
		model = Architect.EggMesh(parent, cf, 1.4, rarity.Color, rarity.Accent)
	else
		model:PivotTo(cf)
		model.Parent = parent
	end
	model.Name = "WorldEgg_" .. def.Kind .. "_" .. def.Rarity
	model:SetAttribute("WorldEgg", true)
	model:SetAttribute("Rarity", def.Rarity)
	model:SetAttribute("Kind", def.Kind)
	model:SetAttribute("RespawnKey", string.format("%s_%d_%d", def.Kind, def.X, def.Z))

	local primary = model.PrimaryPart or model:FindFirstChildWhichIsA("BasePart", true)
	if primary and primary:IsA("BasePart") then
		MapUtil.Prompt(primary, "CollectWorldEgg", "Collect Egg", rarity.DisplayName, 12)
		MapUtil.Light(primary, rarity.Color, 1.6, 18)
		MapUtil.Label(primary, rarity.DisplayName, rarity.Color, 3, 28)
		-- Soft bob
		task.defer(function()
			local base = primary.CFrame
			while model.Parent and primary.Parent do
				TweenService:Create(primary, TweenInfo.new(1.4, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), {
					CFrame = base * CFrame.new(0, 0.6, 0),
				}):Play()
				task.wait(5)
			end
		end)
	end
	active[model] = true
	return model
end

function WorldEggService.SpawnAll()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if not world then
		return
	end
	local f = folder()
	f:ClearAllChildren()
	table.clear(active)
	for _, def in SPAWN_DEFS do
		pcall(function()
			spawnOne(def, f)
		end)
	end
	print(string.format("[EggsAfterDark] WorldEggs spawned: %d", #f:GetChildren()))
end

local function rewardCollect(player: Player, model: Model)
	local rarityId = model:GetAttribute("Rarity") or "Common"
	local kind = model:GetAttribute("Kind") or "Nest"
	local rarity = GameInfo.GetRarity(rarityId)
	local cash = math.floor((rarity and rarity.BaseValue or 30) * 0.85)
	if PlayerService then
		PlayerService.AddCash(player, cash)
	end
	-- Also try place a matching egg on their nest
	if EggService and PlotService then
		local plot = PlotService.GetPlot(player)
		if plot then
			pcall(function()
				EggService.CreateEggOnPlot(plot, rarityId, "Normal", rarity and rarity.BaseValue or 30)
			end)
		end
	end
	Remotes.Event("Notify"):FireClient(player, {
		kind = "success",
		text = string.format("Collected %s (+%s)%s", rarity and rarity.DisplayName or rarityId, GameInfo.FormatCash(cash), if PlotService and PlotService.GetPlot(player) then " → nest" else ""),
	})
	Remotes.Event("HatchFx"):FireClient(player, { kind = "collect", rarity = rarityId })
end

local function collect(player: Player, model: Model)
	if not active[model] or not model.Parent then
		return
	end
	active[model] = nil
	local key = model:GetAttribute("RespawnKey")
	local rarity = model:GetAttribute("Rarity")
	local kind = model:GetAttribute("Kind")
	local x = model:GetAttribute("SpawnX")
	-- Parse from name/attrs via SPAWN_DEFS match
	local def = nil
	for _, d in SPAWN_DEFS do
		if d.Kind == kind and d.Rarity == rarity then
			-- approximate match by nearby position
			local primary = model.PrimaryPart or model:FindFirstChildWhichIsA("BasePart", true)
			if primary then
				local p = primary.Position
				if math.abs(p.X - (d.X + d.Offset.X)) < 40 and math.abs(p.Z - (d.Z + d.Offset.Z)) < 40 then
					def = d
					break
				end
			end
		end
	end

	rewardCollect(player, model)

	-- Pop effect
	for _, p in model:GetDescendants() do
		if p:IsA("BasePart") then
			p.CanCollide = false
			TweenService:Create(p, TweenInfo.new(0.35), { Transparency = 1, Size = p.Size * 1.4 }):Play()
		end
	end
	task.delay(0.4, function()
		if model.Parent then
			model:Destroy()
		end
	end)

	if def then
		task.delay(RESPAWN_SECONDS, function()
			local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
			if not world then
				return
			end
			pcall(function()
				spawnOne(def, folder())
			end)
		end)
	end
end

function WorldEggService.Init(deps)
	PlayerService = deps.PlayerService
	EggService = deps.EggService
	PlotService = deps.PlotService
	DataService = deps.DataService

	task.defer(function()
		task.wait(1)
		WorldEggService.SpawnAll()
	end)

	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name ~= "CollectWorldEgg" then
			return
		end
		local model = prompt.Parent
		while model and not model:IsA("Model") do
			model = model.Parent
		end
		if model and model:GetAttribute("WorldEgg") then
			collect(player, model)
		end
	end)
end

return WorldEggService
