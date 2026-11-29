local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local PlotService = {}

local playerToPlot: { [Player]: Folder } = {}

local function plotsFolder(): Folder?
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if not world then
		return nil
	end
	return world:FindFirstChild("Plots") :: Folder?
end

local function updateNestLabel(plot: Folder, player: Player?)
	local sign = plot:FindFirstChild("OwnerSign", true)
	if not sign then
		return
	end
	local bb = sign:FindFirstChild("Label")
	local label = bb and bb:FindFirstChildOfClass("TextLabel")
	if label then
		if player then
			label.Text = player.DisplayName .. "'s Nest"
			label.TextColor3 = Color3.fromRGB(120, 255, 200)
		else
			label.Text = "Empty Nest"
			label.TextColor3 = Color3.fromRGB(200, 180, 255)
		end
	end
end

function PlotService.GetPlot(player: Player): Folder?
	return playerToPlot[player]
end

function PlotService.GetOwner(plot: Folder): Player?
	local ownerValue = plot:FindFirstChild("Owner")
	if ownerValue and ownerValue:IsA("ObjectValue") then
		local owner = ownerValue.Value
		if owner and owner:IsA("Player") then
			return owner
		end
	end
	return nil
end

function PlotService.GetMaxSlots(player: Player): number
	local GameInfo = require(ReplicatedStorage.Shared.GameInfo)
	local PlayerService = require(script.Parent:FindFirstChild("PlayerService"))
	local base = GameInfo.MaxEggsPerPlot
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return base
	end
	local cap = (profile.Upgrades and profile.Upgrades.Capacity) or 0
	return base + cap
end

function PlotService.Assign(player: Player): Folder?
	if playerToPlot[player] then
		return playerToPlot[player]
	end
	local plots = plotsFolder()
	if not plots then
		return nil
	end
	for _, plot in plots:GetChildren() do
		if plot:IsA("Folder") then
			local ownerValue = plot:FindFirstChild("Owner")
			if ownerValue and ownerValue:IsA("ObjectValue") and ownerValue.Value == nil then
				ownerValue.Value = player
				playerToPlot[player] = plot
				updateNestLabel(plot, player)
				plot:SetAttribute("LockdownUntil", 0)

				local spawn = plot:FindFirstChild("PlotSpawn")
				if spawn and spawn:IsA("BasePart") and player.Character then
					local hrp = player.Character:FindFirstChild("HumanoidRootPart")
					if hrp and hrp:IsA("BasePart") then
						hrp.CFrame = spawn.CFrame + Vector3.new(0, 3, 0)
					end
				end

				Remotes.Event("PlotAssigned"):FireClient(player, plot.Name)
				Remotes.Event("Notify"):FireClient(player, {
					kind = "info",
					text = "Nest claimed: " .. plot.Name,
				})
				return plot
			end
		end
	end
	Remotes.Event("Notify"):FireClient(player, {
		kind = "error",
		text = "No free nests — server is full!",
	})
	return nil
end

-- Despawn world eggs only; NEVER wipe saved profile eggs.
function PlotService.Release(player: Player)
	local plot = playerToPlot[player]
	if not plot then
		return
	end
	local eggs = plot:FindFirstChild("Eggs")
	if eggs then
		eggs:ClearAllChildren()
	end
	local creatures = plot:FindFirstChild("Creatures")
	if creatures then
		creatures:ClearAllChildren()
	end
	local ownerValue = plot:FindFirstChild("Owner")
	if ownerValue and ownerValue:IsA("ObjectValue") then
		ownerValue.Value = nil
	end
	updateNestLabel(plot, nil)
	plot:SetAttribute("LockdownUntil", 0)
	-- Restore showcase tier so empty nests still advertise progression
	local idx = plot:GetAttribute("PlotIndex")
	local showcase = { 1, 2, 3, 4, 2, 3, 4, 1 }
	local tier = if typeof(idx) == "number" then showcase[idx] or 1 else 1
	local ok, MapPlots = pcall(function()
		return require(script.Parent.MapPlots)
	end)
	if ok and MapPlots and MapPlots.ApplyTier then
		MapPlots.ApplyTier(plot, tier)
	end
	playerToPlot[player] = nil
end

function PlotService.IsLockdown(plot: Folder): boolean
	local untilTime = plot:GetAttribute("LockdownUntil")
	if typeof(untilTime) ~= "number" then
		return false
	end
	return workspace:GetServerTimeNow() < untilTime
end

function PlotService.Init()
	Players.PlayerRemoving:Connect(function(player)
		PlotService.Release(player)
	end)
end

return PlotService
