-- Claimable world secrets (one-time per player per server session + profile flag).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local SecretsService = {}

local PlayerService
local DataService
local EggService
local PlotService

local claimedSession: { [number]: { [string]: boolean } } = {}

local SECRET_DEFS = {
	DevRoom = { reward = "cash", amount = 75, egg = nil, message = "Found the Dev Room! +$75 lore tip." },
	SewerChest = { reward = "cash", amount = 250, message = "Golden sewer chest cracked! +$250" },
	AbandonedNest = { reward = "egg", rarity = "Rare", mutation = "Normal", value = 120, message = "Abandoned nest egg claimed!" },
	Lighthouse = { reward = "egg", rarity = "Epic", mutation = "Normal", value = 300, message = "Lighthouse vault egg!" },
	Rooftop = { reward = "cash", amount = 100, message = "Rooftop daily egg stash +$100" },
	DragonCave = { reward = "egg", rarity = "Legendary", mutation = "Golden", value = 2000, message = "DRAGON CAVE LEGENDARY!" },
	SecretNPC = { reward = "cash", amount = 150, message = "Secret NPC slipped you $150..." },
	BMVault = { reward = "cash", amount = 400, message = "Black Market vault emptied +$400" },
}

local function tagExistingSecrets()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if not world then
		return
	end
	-- Map named models/parts to secret ids
	local map = {
		HiddenEgg_Dev = "DevRoom",
		HiddenEgg_GiantTree = "AbandonedNest",
		HiddenEgg_Cave = "AbandonedNest",
		HiddenEgg_Lighthouse = "Lighthouse",
		HiddenEgg_Rooftop = "Rooftop",
		HiddenEgg_Cavern = "Lighthouse",
		GoldenChest = "SewerChest",
		Secret_BMVault = "BMVault",
		HiddenEgg_DragonCave = "DragonCave",
		SecretAlley = "SecretNPC",
		AbandonedNest = "AbandonedNest",
	}
	for _, desc in world:GetDescendants() do
		local id = map[desc.Name]
		if id and (desc:IsA("BasePart") or desc:IsA("Model")) then
			local part = if desc:IsA("Model") then (desc.PrimaryPart or desc:FindFirstChildWhichIsA("BasePart")) else desc
			if part and part:IsA("BasePart") then
				part:SetAttribute("SecretId", id)
				if not part:FindFirstChildOfClass("ProximityPrompt") then
					local prompt = Instance.new("ProximityPrompt")
					prompt.Name = "ClaimSecret"
					prompt.ActionText = "Claim Secret"
					prompt.ObjectText = id
					prompt.HoldDuration = 0.6
					prompt.MaxActivationDistance = 12
					prompt.RequiresLineOfSight = false
					prompt.Parent = part
				end
			end
		end
	end
end

function SecretsService.Claim(player: Player, secretId: string): (boolean, string?)
	local def = SECRET_DEFS[secretId]
	if not def then
		return false, "Unknown secret"
	end
	claimedSession[player.UserId] = claimedSession[player.UserId] or {}
	if claimedSession[player.UserId][secretId] then
		return false, "Already claimed this session"
	end
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return false, "No profile"
	end
	profile.Secrets = profile.Secrets or {}
	-- Rooftop is daily; others once ever
	if secretId ~= "Rooftop" and profile.Secrets[secretId] then
		return false, "You already found this secret"
	end

	claimedSession[player.UserId][secretId] = true
	profile.Secrets[secretId] = true
	DataService.MarkDirty(player)

	if def.reward == "cash" then
		PlayerService.AddCash(player, def.amount or 50)
	elseif def.reward == "egg" then
		local plot = PlotService.GetPlot(player)
		if plot then
			EggService.CreateEggOnPlot(plot, def.rarity or "Rare", def.mutation or "Normal", def.value)
		else
			PlayerService.AddCash(player, def.value or 100)
		end
	end
	PlayerService.AddXP(player, 40)
	return true, def.message or "Secret found!"
end

function SecretsService.Init(deps)
	PlayerService = deps.PlayerService
	DataService = deps.DataService
	EggService = deps.EggService
	PlotService = deps.PlotService

	task.defer(tagExistingSecrets)

	local ProximityPromptService = game:GetService("ProximityPromptService")
	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name ~= "ClaimSecret" then
			return
		end
		local part = prompt.Parent
		if not part then
			return
		end
		local id = part:GetAttribute("SecretId")
		if typeof(id) ~= "string" then
			id = prompt.ObjectText
		end
		local ok, msg = SecretsService.Claim(player, id)
		Remotes.Event("Notify"):FireClient(player, {
			kind = if ok then "success" else "error",
			text = msg or "",
		})
		if ok then
			Remotes.Event("Announcement"):FireAllClients({
				kind = "secret",
				text = player.DisplayName .. " found a secret!",
			})
		end
	end)

	Players.PlayerRemoving:Connect(function(player)
		claimedSession[player.UserId] = nil
	end)
end

return SecretsService
