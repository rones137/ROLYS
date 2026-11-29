local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local PlotService
local CycleService

local EggService = {}

local function ensureLeaderstats(player: Player)
	local stats = player:FindFirstChild("leaderstats")
	if not stats then
		stats = Instance.new("Folder")
		stats.Name = "leaderstats"
		stats.Parent = player
	end

	local cash = stats:FindFirstChild("Cash")
	if not cash then
		cash = Instance.new("IntValue")
		cash.Name = "Cash"
		cash.Value = GameInfo.StartingCash
		cash.Parent = stats
	end

	local eggs = stats:FindFirstChild("Eggs")
	if not eggs then
		eggs = Instance.new("IntValue")
		eggs.Name = "Eggs"
		eggs.Value = 0
		eggs.Parent = stats
	end

	local stolen = stats:FindFirstChild("Stolen")
	if not stolen then
		stolen = Instance.new("IntValue")
		stolen.Name = "Stolen"
		stolen.Value = 0
		stolen.Parent = stats
	end

	return stats
end

local function getCash(player: Player): IntValue
	return ensureLeaderstats(player):FindFirstChild("Cash") :: IntValue
end

local function getEggsStat(player: Player): IntValue
	return ensureLeaderstats(player):FindFirstChild("Eggs") :: IntValue
end

local function recountEggs(player: Player)
	local plot = PlotService.GetPlot(player)
	local count = 0
	if plot then
		local folder = plot:FindFirstChild("Eggs")
		if folder then
			count = #folder:GetChildren()
		end
	end
	getEggsStat(player).Value = count
end

local function refreshEggBillboard(egg: BasePart)
	local rarityId = egg:GetAttribute("Rarity") or "Common"
	local value = egg:GetAttribute("Value") or 0
	local rarity = GameInfo.GetRarity(rarityId)

	local bb = egg:FindFirstChild("EggBillboard")
	if not bb then
		bb = Instance.new("BillboardGui")
		bb.Name = "EggBillboard"
		bb.Size = UDim2.fromOffset(160, 50)
		bb.StudsOffset = Vector3.new(0, 2.2, 0)
		bb.AlwaysOnTop = true
		bb.Parent = egg

		local label = Instance.new("TextLabel")
		label.Name = "Text"
		label.BackgroundTransparency = 1
		label.Size = UDim2.fromScale(1, 1)
		label.Font = Enum.Font.GothamBold
		label.TextScaled = true
		label.TextStrokeTransparency = 0.4
		label.Parent = bb
	end

	local label = bb:FindFirstChild("Text")
	if label and label:IsA("TextLabel") then
		label.Text = string.format("%s\n$%d", rarity.DisplayName, value)
		label.TextColor3 = rarity.Color
	end
end

local function eggSlots(plot: Folder): { CFrame }
	local pad = plot:FindFirstChild("NestPad")
	if not pad or not pad:IsA("BasePart") then
		return { CFrame.new(0, 3, 0) }
	end
	local origin = pad.CFrame
	local slots = {}
	local cols = 3
	for i = 0, GameInfo.MaxEggsPerPlot - 1 do
		local row = math.floor(i / cols)
		local col = i % cols
		local offset = Vector3.new((col - 1) * 4, 2.2, (row - 0.5) * 4)
		table.insert(slots, origin * CFrame.new(offset))
	end
	return slots
end

local function createEggModel(plot: Folder, rarityId: string, value: number?): BasePart?
	local folder = plot:FindFirstChild("Eggs")
	if not folder then
		return nil
	end
	if #folder:GetChildren() >= GameInfo.MaxEggsPerPlot then
		return nil
	end

	local rarity = GameInfo.GetRarity(rarityId)
	local slots = eggSlots(plot)
	local index = #folder:GetChildren() + 1
	local cf = slots[index] or slots[#slots]

	local egg = Instance.new("Part")
	egg.Name = rarity.Id .. "Egg"
	egg.Shape = Enum.PartType.Ball
	egg.Material = Enum.Material.SmoothPlastic
	egg.Color = rarity.Color
	egg.Size = Vector3.new(2.4, 3, 2.4)
	egg.Anchored = true
	egg.CanCollide = false
	egg.CFrame = cf
	egg:SetAttribute("Rarity", rarity.Id)
	egg:SetAttribute("Value", value or rarity.BaseValue)
	egg:SetAttribute("GrowPerSecond", rarity.GrowPerSecond)
	egg.Parent = folder

	local highlight = Instance.new("Highlight")
	highlight.FillColor = rarity.Color
	highlight.OutlineColor = Color3.new(1, 1, 1)
	highlight.FillTransparency = 0.7
	highlight.OutlineTransparency = 0.2
	highlight.Parent = egg

	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "StealPrompt"
	prompt.ActionText = "Steal"
	prompt.ObjectText = rarity.DisplayName
	prompt.HoldDuration = GameInfo.StealHoldSeconds
	prompt.MaxActivationDistance = 10
	prompt.RequiresLineOfSight = false
	prompt.Enabled = false
	prompt.Parent = egg

	refreshEggBillboard(egg)
	return egg
end

function EggService.SyncStealPrompts()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if not world then
		return
	end
	local plots = world:FindFirstChild("Plots")
	if not plots then
		return
	end
	local isNight = CycleService.IsNight()
	for _, plot in plots:GetChildren() do
		local eggs = plot:FindFirstChild("Eggs")
		if eggs then
			for _, egg in eggs:GetChildren() do
				local prompt = egg:FindFirstChild("StealPrompt")
				if prompt and prompt:IsA("ProximityPrompt") then
					prompt.Enabled = isNight
				end
			end
		end
	end
end

function EggService.BuyEgg(player: Player, rarityId: string): (boolean, string?)
	local rarity = nil
	for _, r in GameInfo.Rarities do
		if r.Id == rarityId then
			rarity = r
			break
		end
	end
	if not rarity then
		return false, "Unknown egg type"
	end

	local plot = PlotService.GetPlot(player)
	if not plot then
		return false, "Claim a nest first"
	end

	local folder = plot:FindFirstChild("Eggs")
	if folder and #folder:GetChildren() >= GameInfo.MaxEggsPerPlot then
		return false, "Nest is full (max " .. GameInfo.MaxEggsPerPlot .. ")"
	end

	local cash = getCash(player)
	if cash.Value < rarity.Price then
		return false, "Need $" .. rarity.Price
	end

	cash.Value -= rarity.Price
	local egg = createEggModel(plot, rarity.Id)
	if not egg then
		cash.Value += rarity.Price
		return false, "Could not place egg"
	end

	recountEggs(player)
	EggService.SyncStealPrompts()
	Remotes.Event("EggUpdate"):FireClient(player, { action = "bought", rarity = rarity.Id })
	return true, "Hatched " .. rarity.DisplayName .. "!"
end

function EggService.SellEggs(player: Player): (boolean, string?, number?)
	local plot = PlotService.GetPlot(player)
	if not plot then
		return false, "No nest", 0
	end
	local folder = plot:FindFirstChild("Eggs")
	if not folder or #folder:GetChildren() == 0 then
		return false, "No eggs to sell", 0
	end

	local total = 0
	for _, egg in folder:GetChildren() do
		if egg:IsA("BasePart") then
			total += (egg:GetAttribute("Value") :: number) or 0
		end
	end
	folder:ClearAllChildren()
	getCash(player).Value += total
	recountEggs(player)
	Remotes.Event("EggUpdate"):FireClient(player, { action = "sold", amount = total })
	return true, "Sold eggs for $" .. total, total
end

function EggService.TakeEggFromPlot(egg: BasePart): (Folder?, string?, number?)
	local folder = egg.Parent
	if not folder or not folder:IsA("Folder") or folder.Name ~= "Eggs" then
		return nil
	end
	local plot = folder.Parent
	if not plot or not plot:IsA("Folder") then
		return nil
	end
	local rarityId = egg:GetAttribute("Rarity") or "Common"
	local value = egg:GetAttribute("Value") or GameInfo.GetRarity(rarityId).BaseValue
	egg:Destroy()
	local owner = PlotService.GetOwner(plot)
	if owner then
		recountEggs(owner)
	end
	return plot, rarityId, value
end

function EggService.PlaceEggOnPlot(plot: Folder, rarityId: string, value: number): BasePart?
	local egg = createEggModel(plot, rarityId, value)
	local owner = PlotService.GetOwner(plot)
	if owner then
		recountEggs(owner)
	end
	EggService.SyncStealPrompts()
	return egg
end

function EggService.SetupPlayer(player: Player)
	ensureLeaderstats(player)
end

function EggService.Init(deps)
	PlotService = deps.PlotService
	CycleService = deps.CycleService

	Remotes.Function("BuyEgg").OnServerInvoke = function(player, rarityId)
		if typeof(rarityId) ~= "string" then
			return { ok = false, message = "Bad request" }
		end
		local ok, message = EggService.BuyEgg(player, rarityId)
		return { ok = ok, message = message }
	end

	Remotes.Function("SellEggs").OnServerInvoke = function(player)
		local ok, message, amount = EggService.SellEggs(player)
		return { ok = ok, message = message, amount = amount }
	end

	-- Growth loop
	task.spawn(function()
		while true do
			task.wait(GameInfo.EggGrowInterval)
			local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
			if not world then
				continue
			end
			local plots = world:FindFirstChild("Plots")
			if not plots then
				continue
			end
			for _, plot in plots:GetChildren() do
				local folder = plot:FindFirstChild("Eggs")
				if folder then
					for _, egg in folder:GetChildren() do
						if egg:IsA("BasePart") then
							local grow = egg:GetAttribute("GrowPerSecond") or 1
							local value = egg:GetAttribute("Value") or 0
							egg:SetAttribute("Value", value + grow)
							refreshEggBillboard(egg)
						end
					end
				end
			end
		end
	end)

	-- Keep steal prompts in sync with phase
	task.spawn(function()
		local last = nil
		while true do
			task.wait(0.5)
			local now = CycleService.GetPhase()
			if now ~= last then
				last = now
				EggService.SyncStealPrompts()
			end
		end
	end)

	Players.PlayerAdded:Connect(function(player)
		EggService.SetupPlayer(player)
	end)
	for _, player in Players:GetPlayers() do
		EggService.SetupPlayer(player)
	end
end

return EggService
