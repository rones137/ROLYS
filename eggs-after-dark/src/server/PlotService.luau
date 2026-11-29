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
	local marker = plot:FindFirstChild("NestMarker")
	if not marker then
		return
	end
	local bb = marker:FindFirstChild("Label")
	if not bb then
		return
	end
	local label = bb:FindFirstChildOfClass("TextLabel")
	if label then
		if player then
			label.Text = player.DisplayName .. "'s Nest"
			label.TextColor3 = Color3.fromRGB(120, 255, 180)
		else
			label.Text = plot.Name
			label.TextColor3 = Color3.fromRGB(255, 200, 160)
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

				local spawn = plot:FindFirstChild("PlotSpawn")
				if spawn and spawn:IsA("SpawnLocation") and player.Character then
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

function PlotService.Release(player: Player)
	local plot = playerToPlot[player]
	if not plot then
		return
	end

	local eggs = plot:FindFirstChild("Eggs")
	if eggs then
		eggs:ClearAllChildren()
	end

	local ownerValue = plot:FindFirstChild("Owner")
	if ownerValue and ownerValue:IsA("ObjectValue") then
		ownerValue.Value = nil
	end
	updateNestLabel(plot, nil)
	playerToPlot[player] = nil
end

function PlotService.Init()
	Players.PlayerRemoving:Connect(function(player)
		PlotService.Release(player)
	end)
end

return PlotService
