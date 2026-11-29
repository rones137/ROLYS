local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local WorldBuilder = require(script:WaitForChild("WorldBuilder"))
local CycleService = require(script:WaitForChild("CycleService"))
local PlotService = require(script:WaitForChild("PlotService"))
local EggService = require(script:WaitForChild("EggService"))
local StealService = require(script:WaitForChild("StealService"))
local CombatLight = require(script:WaitForChild("CombatLight"))

Remotes.Ensure()
WorldBuilder.Build()
PlotService.Init()
CycleService.Start(WorldBuilder)

EggService.Init({
	PlotService = PlotService,
	CycleService = CycleService,
})

StealService.Init({
	PlotService = PlotService,
	EggService = EggService,
	CycleService = CycleService,
})

CombatLight.Init({
	PlotService = PlotService,
	StealService = StealService,
	CycleService = CycleService,
})

Remotes.Function("GetState").OnServerInvoke = function(player)
	local plot = PlotService.GetPlot(player)
	return {
		cycle = CycleService.GetSnapshot(),
		plot = plot and plot.Name or nil,
		carrying = StealService.GetCarry(player) ~= nil,
		version = GameInfo.Version,
	}
end

local function onPlayer(player: Player)
	EggService.SetupPlayer(player)
	task.defer(function()
		PlotService.Assign(player)
		Remotes.Event("CycleChanged"):FireClient(player, CycleService.GetSnapshot())
		Remotes.Event("Notify"):FireClient(player, {
			kind = "info",
			text = "Day = hatch & grow. Night = steal. Sell at the green pad.",
		})
	end)

	player.CharacterAdded:Connect(function(character)
		task.wait(0.3)
		local plot = PlotService.GetPlot(player)
		local spawn = plot and plot:FindFirstChild("PlotSpawn")
		local hrp = character:FindFirstChild("HumanoidRootPart")
		if spawn and spawn:IsA("BasePart") and hrp and hrp:IsA("BasePart") then
			hrp.CFrame = spawn.CFrame + Vector3.new(0, 3, 0)
		end
	end)
end

Players.PlayerAdded:Connect(onPlayer)
for _, player in Players:GetPlayers() do
	onPlayer(player)
end

print(string.format("[%s] server online — v%s (neon heist)", GameInfo.Name, GameInfo.Version))
