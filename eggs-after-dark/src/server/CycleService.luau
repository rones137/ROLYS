local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local CycleService = {}

local phase = GameInfo.Phases.Day
local phaseEndsAt = 0
local running = false
local WorldBuilder

function CycleService.GetPhase(): string
	return phase
end

function CycleService.GetEndsAt(): number
	return phaseEndsAt
end

function CycleService.IsNight(): boolean
	return phase == GameInfo.Phases.Night
end

function CycleService.GetSnapshot()
	return {
		phase = phase,
		endsAt = phaseEndsAt,
		serverTime = workspace:GetServerTimeNow(),
	}
end

local function broadcast()
	Remotes.Event("CycleChanged"):FireAllClients(CycleService.GetSnapshot())
	Remotes.Event("PhaseFlash"):FireAllClients(phase)
end

local function setPhase(nextPhase: string, duration: number)
	phase = nextPhase
	phaseEndsAt = workspace:GetServerTimeNow() + duration
	if WorldBuilder then
		WorldBuilder.ApplyPhaseLighting(phase)
	end
	broadcast()
	print(string.format("[%s] phase → %s (%ds)", GameInfo.Name, phase, duration))
end

function CycleService.Start(worldBuilderModule)
	if running then
		return
	end
	running = true
	WorldBuilder = worldBuilderModule

	setPhase(GameInfo.Phases.Day, GameInfo.DayLengthSeconds)

	task.spawn(function()
		while running do
			local remaining = phaseEndsAt - workspace:GetServerTimeNow()
			if remaining <= 0 then
				if phase == GameInfo.Phases.Day then
					setPhase(GameInfo.Phases.Night, GameInfo.NightLengthSeconds)
				else
					setPhase(GameInfo.Phases.Day, GameInfo.DayLengthSeconds)
				end
			else
				task.wait(math.min(0.5, remaining))
			end
		end
	end)
end

return CycleService
