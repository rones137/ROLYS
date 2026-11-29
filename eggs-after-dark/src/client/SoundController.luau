--[[
	Sound architecture without invented asset IDs.
	Uses only empty Sound instances + optional volume settings —
	ready to wire verified rbxassetids later.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local SoundController = {}

local folder: Folder
local enabled = true

local function ensureFolder()
	folder = SoundService:FindFirstChild("EggsAfterDarkSounds")
	if folder then
		return folder
	end
	folder = Instance.new("Folder")
	folder.Name = "EggsAfterDarkSounds"
	folder.Parent = SoundService
	return folder
end

local function make(name: string)
	local s = Instance.new("Sound")
	s.Name = name
	s.Volume = 0.35
	s.RollOffMaxDistance = 80
	-- Intentionally no SoundId until verified assets are configured
	s.Parent = ensureFolder()
	return s
end

function SoundController.Start()
	ensureFolder()
	make("UI")
	make("Hatch")
	make("RareHatch")
	make("Coin")
	make("Alarm")
	make("Night")
	make("Day")
	make("Bonk")

	Remotes.Event("PhaseFlash").OnClientEvent:Connect(function(phase)
		if not enabled then
			return
		end
		-- Soft click via playing empty sound is no-op; keep hook for future IDs
		local s = folder:FindFirstChild(phase == "Night" and "Night" or "Day")
		if s and s:IsA("Sound") and s.SoundId ~= "" then
			s:Play()
		end
	end)

	Remotes.Event("HatchFx").OnClientEvent:Connect(function(payload)
		if not enabled or typeof(payload) ~= "table" then
			return
		end
		local name = if payload.rarity == "Legendary" or payload.rarity == "Mythic" then "RareHatch" else "Hatch"
		local s = folder:FindFirstChild(name)
		if s and s:IsA("Sound") and s.SoundId ~= "" then
			s:Play()
		end
	end)
end

return SoundController
