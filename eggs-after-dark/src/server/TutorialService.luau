local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local TutorialService = {}

local PlayerService
local DataService

local STEPS = {
	{ id = 1, text = "Welcome to the Night Market, smuggler." },
	{ id = 2, text = "This glowing nest is YOURS. Eggs grow here." },
	{ id = 3, text = "Visit the cyan EGG SHOP and buy a Common egg." },
	{ id = 4, text = "Hold HATCH on your egg — or sell at the green pad." },
	{ id = 5, text = "When night falls, steal from other nests." },
	{ id = 6, text = "Carry stolen eggs home. Watch for frying pans!" },
	{ id = 7, text = "Upgrade defenses. Rebirth when rich. Have fun." },
}

function TutorialService.Start(player: Player)
	local profile = PlayerService.GetProfile(player)
	if not profile or profile.TutorialDone then
		return
	end
	for _, step in STEPS do
		Remotes.Event("TutorialStep"):FireClient(player, step)
		task.wait(0.05)
	end
end

function TutorialService.Skip(player: Player)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return
	end
	profile.TutorialDone = true
	DataService.MarkDirty(player)
end

function TutorialService.Init(deps)
	PlayerService = deps.PlayerService
	DataService = deps.DataService

	Remotes.Function("SkipTutorial").OnServerInvoke = function(player)
		TutorialService.Skip(player)
		return { ok = true }
	end

	Remotes.Function("SetSetting").OnServerInvoke = function(player, key, value)
		local profile = PlayerService.GetProfile(player)
		if not profile then
			return { ok = false }
		end
		profile.Settings = profile.Settings or {}
		if typeof(key) ~= "string" then
			return { ok = false }
		end
		if key == "SkipHatchAnim" or key == "Music" or key == "Sfx" then
			profile.Settings[key] = value and true or false
			DataService.MarkDirty(player)
			return { ok = true, settings = profile.Settings }
		end
		return { ok = false }
	end
end

return TutorialService
