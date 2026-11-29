local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local CycleService = {}

local phase = GameInfo.Phases.Day
local phaseEndsAt = 0
local running = false
local WorldBuilder
local warned = false
local onPhaseCallbacks = {}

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
		warning = warned,
	}
end

function CycleService.OnPhaseChanged(fn)
	table.insert(onPhaseCallbacks, fn)
end

local function broadcast()
	Remotes.Event("CycleChanged"):FireAllClients(CycleService.GetSnapshot())
	Remotes.Event("PhaseFlash"):FireAllClients(phase)
end

local function setPhase(nextPhase: string, duration: number)
	phase = nextPhase
	phaseEndsAt = workspace:GetServerTimeNow() + duration
	warned = false
	if WorldBuilder then
		WorldBuilder.ApplyPhaseLighting(phase)
	end
	broadcast()
	for _, fn in onPhaseCallbacks do
		task.spawn(fn, phase)
	end
	if phase == GameInfo.Phases.Night then
		Remotes.Event("Announcement"):FireAllClients({
			kind = "phase",
			text = "THE CITY IS OPEN. RUN.",
		})
	else
		Remotes.Event("Announcement"):FireAllClients({
			kind = "phase",
			text = "THE SUN IS UP. THE MARKET IS SAFE.",
		})
	end
	print(string.format("[%s] phase → %s (%ds)", GameInfo.Name, phase, duration))
end

function CycleService.ForcePhase(nextPhase: string)
	if nextPhase == GameInfo.Phases.Night then
		setPhase(GameInfo.Phases.Night, GameInfo.NightLengthSeconds)
	else
		setPhase(GameInfo.Phases.Day, GameInfo.DayLengthSeconds)
	end
end

function CycleService.Start(worldBuilderModule)
	if running then
		return
	end
	running = true
	WorldBuilder = worldBuilderModule
	-- Game is "After Dark" — start in cozy night so the map matches concept art
	setPhase(GameInfo.Phases.Night, GameInfo.NightLengthSeconds)

	task.spawn(function()
		while running do
			local now = workspace:GetServerTimeNow()
			local remaining = phaseEndsAt - now
			if phase == GameInfo.Phases.Day and not warned and remaining <= GameInfo.NightWarningSeconds then
				warned = true
				Remotes.Event("Announcement"):FireAllClients({
					kind = "warning",
					text = "THE LIGHTS ARE FADING...",
				})
				Remotes.Event("Notify"):FireAllClients({
					kind = "error",
					text = string.format("%d SECONDS UNTIL NIGHT", math.max(1, math.floor(remaining))),
				})
			end
			if remaining <= 0 then
				if phase == GameInfo.Phases.Day then
					setPhase(GameInfo.Phases.Night, GameInfo.NightLengthSeconds)
				else
					setPhase(GameInfo.Phases.Day, GameInfo.DayLengthSeconds)
				end
			else
				task.wait(math.min(0.35, remaining))
			end
		end
	end)
end

return CycleService
