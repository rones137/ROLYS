local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local StealService = {}

local PlotService
local EggService
local CycleService

-- thief userId -> carried egg data
local carrying: { [number]: { rarityId: string, value: number, fromPlot: string } } = {}
local carryParts: { [number]: BasePart } = {}
local lastStealAt: { [number]: number } = {}

local function clearCarryVisual(userId: number)
	local part = carryParts[userId]
	if part then
		part:Destroy()
		carryParts[userId] = nil
	end
end

local function attachCarryVisual(player: Player, rarityId: string, value: number)
	clearCarryVisual(player.UserId)
	local character = player.Character
	if not character then
		return
	end
	local hrp = character:FindFirstChild("HumanoidRootPart")
	if not hrp or not hrp:IsA("BasePart") then
		return
	end

	local rarity = GameInfo.GetRarity(rarityId)
	local egg = Instance.new("Part")
	egg.Name = "CarriedEgg"
	egg.Shape = Enum.PartType.Ball
	egg.Size = Vector3.new(1.8, 2.2, 1.8)
	egg.Color = rarity.Color
	egg.Material = Enum.Material.Neon
	egg.CanCollide = false
	egg.Massless = true
	egg.CFrame = hrp.CFrame * CFrame.new(0, 2.5, 0)
	egg.Parent = character

	local weld = Instance.new("WeldConstraint")
	weld.Part0 = hrp
	weld.Part1 = egg
	weld.Parent = egg

	local bb = Instance.new("BillboardGui")
	bb.Size = UDim2.fromOffset(120, 36)
	bb.StudsOffset = Vector3.new(0, 1.8, 0)
	bb.AlwaysOnTop = true
	bb.Parent = egg
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.GothamBold
	label.TextScaled = true
	label.TextColor3 = rarity.Color
	label.Text = "STOLEN $" .. tostring(value)
	label.Parent = bb

	carryParts[player.UserId] = egg
end

function StealService.GetCarry(player: Player)
	return carrying[player.UserId]
end

function StealService.ClearCarry(player: Player, silent: boolean?)
	carrying[player.UserId] = nil
	clearCarryVisual(player.UserId)
	if not silent then
		Remotes.Event("Notify"):FireClient(player, {
			kind = "info",
			text = "You dropped the stolen egg",
		})
	end
end

function StealService.ReturnCarryToVictim(thief: Player)
	local data = carrying[thief.UserId]
	if not data then
		return false
	end

	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local plots = world and world:FindFirstChild("Plots")
	local plot = plots and plots:FindFirstChild(data.fromPlot)
	if plot and plot:IsA("Folder") then
		EggService.PlaceEggOnPlot(plot, data.rarityId, data.value)
		local owner = PlotService.GetOwner(plot)
		if owner then
			Remotes.Event("Notify"):FireClient(owner, {
				kind = "success",
				text = "You busted a thief — egg returned!",
			})
		end
	end

	StealService.ClearCarry(thief, true)
	Remotes.Event("Notify"):FireClient(thief, {
		kind = "error",
		text = "BUSTED! Egg returned to the nest",
	})
	return true
end

function StealService.DepositCarry(player: Player)
	local data = carrying[player.UserId]
	if not data then
		return false, "You are not carrying an egg"
	end
	local plot = PlotService.GetPlot(player)
	if not plot then
		return false, "No nest"
	end
	local folder = plot:FindFirstChild("Eggs")
	if folder and #folder:GetChildren() >= GameInfo.MaxEggsPerPlot then
		return false, "Your nest is full"
	end

	EggService.PlaceEggOnPlot(plot, data.rarityId, data.value)
	local stats = player:FindFirstChild("leaderstats")
	local stolen = stats and stats:FindFirstChild("Stolen")
	if stolen and stolen:IsA("IntValue") then
		stolen.Value += 1
	end

	StealService.ClearCarry(player, true)
	Remotes.Event("Notify"):FireClient(player, {
		kind = "success",
		text = "Stashed stolen " .. GameInfo.GetRarity(data.rarityId).DisplayName .. "!",
	})
	return true, "Stashed"
end

local function trySteal(player: Player, egg: BasePart)
	if not CycleService.IsNight() then
		Remotes.Event("Notify"):FireClient(player, {
			kind = "error",
			text = "Stealing is only allowed at NIGHT",
		})
		return
	end

	if carrying[player.UserId] then
		Remotes.Event("Notify"):FireClient(player, {
			kind = "error",
			text = "Already carrying an egg — stash it at your nest!",
		})
		return
	end

	local now = os.clock()
	if (lastStealAt[player.UserId] or 0) + 1.5 > now then
		return
	end

	local folder = egg.Parent
	local plot = folder and folder.Parent
	if not plot or not plot:IsA("Folder") then
		return
	end

	local owner = PlotService.GetOwner(plot)
	if owner == player then
		Remotes.Event("Notify"):FireClient(player, {
			kind = "info",
			text = "That's your own egg",
		})
		return
	end

	local plotName = plot.Name
	local _, rarityId, value = EggService.TakeEggFromPlot(egg)
	if not rarityId or not value then
		return
	end

	lastStealAt[player.UserId] = now
	carrying[player.UserId] = {
		rarityId = rarityId,
		value = value,
		fromPlot = plotName,
	}
	attachCarryVisual(player, rarityId, value)

	Remotes.Event("Notify"):FireClient(player, {
		kind = "success",
		text = "Stolen! Run home and touch your nest marker to stash",
	})
	if owner then
		Remotes.Event("Notify"):FireClient(owner, {
			kind = "error",
			text = player.DisplayName .. " stole your " .. GameInfo.GetRarity(rarityId).DisplayName .. "!",
		})
	end
end

function StealService.Init(deps)
	PlotService = deps.PlotService
	EggService = deps.EggService
	CycleService = deps.CycleService

	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name == "StealPrompt" then
			local egg = prompt.Parent
			if egg and egg:IsA("BasePart") then
				trySteal(player, egg)
			end
		elseif prompt.Name == "SellPrompt" then
			local ok, message = EggService.SellEggs(player)
			Remotes.Event("Notify"):FireClient(player, {
				kind = ok and "success" or "error",
				text = message or (ok and "Sold" or "Failed"),
			})
		end
	end)

	-- Stash when thief touches their nest marker while carrying
	task.spawn(function()
		while true do
			task.wait(0.25)
			for _, player in Players:GetPlayers() do
				if not carrying[player.UserId] then
					continue
				end
				local plot = PlotService.GetPlot(player)
				local character = player.Character
				local hrp = character and character:FindFirstChild("HumanoidRootPart")
				local marker = plot and plot:FindFirstChild("NestMarker")
				if hrp and marker and marker:IsA("BasePart") and hrp:IsA("BasePart") then
					if (hrp.Position - marker.Position).Magnitude <= 8 then
						StealService.DepositCarry(player)
					end
				end
			end
		end
	end)

	Players.PlayerRemoving:Connect(function(player)
		local data = carrying[player.UserId]
		if data then
			-- return egg to original nest if possible
			local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
			local plots = world and world:FindFirstChild("Plots")
			local plot = plots and plots:FindFirstChild(data.fromPlot)
			if plot and plot:IsA("Folder") then
				EggService.PlaceEggOnPlot(plot, data.rarityId, data.value)
			end
		end
		carrying[player.UserId] = nil
		clearCarryVisual(player.UserId)
		lastStealAt[player.UserId] = nil
	end)

	Players.PlayerAdded:Connect(function(player)
		player.CharacterAdded:Connect(function()
			local data = carrying[player.UserId]
			if data then
				task.wait(0.5)
				attachCarryVisual(player, data.rarityId, data.value)
			end
		end)
	end)
end

return StealService
