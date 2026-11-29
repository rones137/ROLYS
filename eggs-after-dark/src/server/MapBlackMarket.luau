-- Underground Black Market beneath the eastern Neon District.
-- Opens only at night. Escape tunnel back toward plaza/sewers.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local MapUtil = require(script.Parent.MapUtil)

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local MapBlackMarket = {}

local MAGENTA = Color3.fromRGB(255, 60, 180)
local RED = Color3.fromRGB(200, 40, 60)
local PURPLE = Color3.fromRGB(90, 30, 120)
local GOLD = Color3.fromRGB(255, 200, 70)
local CYAN = Color3.fromRGB(80, 220, 255)

function MapBlackMarket.Build(world: Folder, interactive: Folder?)
	local folder = Instance.new("Folder")
	folder.Name = "BlackMarket"
	folder.Parent = world

	local y = -22
	local cx, cz = 250, 100

	-- Main underground hall
	MapUtil.Part({
		Name = "HallFloor",
		Parent = folder,
		Size = Vector3.new(70, 1, 45),
		CFrame = CFrame.new(cx, y, cz),
		Color = Color3.fromRGB(25, 15, 30),
		Material = Enum.Material.Slate,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "HallCeiling",
		Parent = folder,
		Size = Vector3.new(70, 1, 45),
		CFrame = CFrame.new(cx, y + 12, cz),
		Color = Color3.fromRGB(20, 10, 25),
		CanCollide = true,
	})
	for _, wall in {
		{ Vector3.new(70, 12, 1), CFrame.new(cx, y + 6, cz - 22) },
		{ Vector3.new(70, 12, 1), CFrame.new(cx, y + 6, cz + 22) },
		{ Vector3.new(1, 12, 45), CFrame.new(cx - 35, y + 6, cz) },
		{ Vector3.new(1, 12, 45), CFrame.new(cx + 35, y + 6, cz) },
	} do
		MapUtil.Part({
			Name = "Wall",
			Parent = folder,
			Size = wall[1],
			CFrame = wall[2],
			Color = PURPLE,
			CanCollide = true,
		})
	end

	-- Neon signage inside
	MapUtil.Part({
		Name = "BMSign",
		Parent = folder,
		Size = Vector3.new(30, 4, 0.6),
		CFrame = CFrame.new(cx, y + 10, cz - 21),
		Color = MAGENTA,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Label(folder:FindFirstChild("BMSign") :: BasePart, "BLACK MARKET — NO REFUNDS", MAGENTA, 0.5, 40)

	-- Stalls: risky eggs, stolen deals, buffs, tools, mystery, illegal mutation
	local stalls = {
		{ "RISKY EGGS", Color3.fromRGB(255, 100, 80), -24 },
		{ "STOLEN DEALS", Color3.fromRGB(255, 180, 60), -12 },
		{ "TEMP BUFFS", Color3.fromRGB(80, 255, 160), 0 },
		{ "NIGHT TOOLS", Color3.fromRGB(100, 180, 255), 12 },
		{ "MYSTERY BOX", Color3.fromRGB(200, 100, 255), 24 },
	}
	for _, s in stalls do
		local stall = MapUtil.Part({
			Name = "Stall_" .. s[1],
			Parent = folder,
			Size = Vector3.new(10, 5, 6),
			CFrame = CFrame.new(cx + s[3], y + 3, cz - 10),
			Color = Color3.fromRGB(40, 20, 45),
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "StallNeon",
			Parent = folder,
			Size = Vector3.new(10, 0.5, 6.5),
			CFrame = CFrame.new(cx + s[3], y + 6, cz - 10),
			Color = s[2],
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.25,
		})
		MapUtil.Label(stall, s[1], s[2], 4, 28)
	end

	-- Illegal mutation machine
	local illegal = MapUtil.Part({
		Name = "IllegalMutator",
		Parent = folder,
		Size = Vector3.new(12, 10, 10),
		CFrame = CFrame.new(cx, y + 6, cz + 12),
		Color = Color3.fromRGB(60, 10, 40),
		Material = Enum.Material.Metal,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "IllegalDome",
		Parent = folder,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(10, 10, 10),
		CFrame = CFrame.new(cx, y + 12, cz + 12),
		Color = RED,
		Material = Enum.Material.ForceField,
		CanCollide = false,
	})
	MapUtil.Label(illegal, "ILLEGAL MUTATOR", RED, 7, 32)
	MapUtil.Light(illegal, RED, 2, 20)
	illegal:SetAttribute("Interact", "BlackMarket")
	illegal:SetAttribute("NightOnly", true)
	illegal:SetAttribute("DealHint", "IllegalMutation")
	MapUtil.Prompt(illegal, "OpenBlackMarketPrompt", "Risk It", "Illegal Mutator", 12)

	-- Questionable NPC
	local npc = Instance.new("Model")
	npc.Name = "VexDealer"
	npc.Parent = folder
	local torso = MapUtil.Part({
		Name = "Torso",
		Parent = npc,
		Size = Vector3.new(2, 2.2, 1.2),
		CFrame = CFrame.new(cx - 10, y + 2.5, cz + 8),
		Color = Color3.fromRGB(70, 20, 50),
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "Head",
		Parent = npc,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(1.5, 1.5, 1.5),
		CFrame = CFrame.new(cx - 10, y + 4.2, cz + 8),
		Color = Color3.fromRGB(200, 170, 150),
		CanCollide = false,
	})
	MapUtil.Label(torso, "Vex — Don't Ask Questions", MAGENTA, 3.5, 32)

	-- Underground vault (high-risk secret) — hollow room
	MapUtil.Part({
		Name = "UndergroundVaultShell",
		Parent = folder,
		Size = Vector3.new(16, 8, 14),
		CFrame = CFrame.new(cx + 28, y + 4, cz + 14),
		Color = Color3.fromRGB(30, 10, 20),
		CanCollide = false,
		Transparency = 0.15,
	})
	MapUtil.Part({
		Name = "UndergroundVault",
		Parent = folder,
		Size = Vector3.new(14, 1, 12),
		CFrame = CFrame.new(cx + 28, y + 0.5, cz + 14),
		Color = Color3.fromRGB(25, 8, 18),
		CanCollide = true,
	})
	local vaultChest = MapUtil.Part({
		Name = "Secret_BMVault",
		Parent = folder,
		Size = Vector3.new(4, 3, 3),
		CFrame = CFrame.new(cx + 28, y + 2, cz + 14),
		Color = GOLD,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	vaultChest:SetAttribute("SecretId", "BMVault")
	vaultChest:SetAttribute("SecretReward", "cash")
	vaultChest:SetAttribute("SecretAmount", 400)
	MapUtil.Label(vaultChest, "VAULT — HIGH RISK", GOLD, 3, 28)
	MapUtil.Prompt(vaultChest, "ClaimSecret", "Crack Vault", "Black Market Vault", 10)

	-- Interact pad (night only)
	local parentInteractive = interactive or world:FindFirstChild("InteractiveObjects")
	if parentInteractive then
		local pad = MapUtil.Part({
			Name = "BlackMarketPad",
			Parent = parentInteractive,
			Size = Vector3.new(14, 1, 10),
			CFrame = CFrame.new(cx, y + 1.2, cz - 5),
			Color = MAGENTA,
			Material = Enum.Material.Neon,
			CanCollide = true,
		})
		pad:SetAttribute("Interact", "BlackMarket")
		pad:SetAttribute("NightOnly", true)
		MapUtil.Label(pad, "BROWSE BLACK MARKET", MAGENTA, 3, 36)
		MapUtil.Prompt(pad, "OpenBlackMarketPrompt", "Browse Deals", "Black Market", 16)
	end

	-- Stairwell from alley surface (130, 0, 25) down
	for step = 1, 14 do
		MapUtil.Part({
			Name = "BMStair",
			Parent = folder,
			Size = Vector3.new(8, 0.6, 3),
			CFrame = CFrame.new(130, 1 - step * 1.5, 25 + step * 1.2),
			Color = Color3.fromRGB(40, 35, 50),
			Material = Enum.Material.Concrete,
			CanCollide = true,
		})
	end
	-- Landing into hall
	MapUtil.Part({
		Name = "Landing",
		Parent = folder,
		Size = Vector3.new(12, 1, 12),
		CFrame = CFrame.new(130, y + 0.5, 42),
		Color = Color3.fromRGB(35, 30, 45),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "Connector",
		Parent = folder,
		Size = Vector3.new(10, 8, 20),
		CFrame = CFrame.new(135, y + 4, 36),
		Color = Color3.fromRGB(30, 20, 35),
		CanCollide = true,
	})

	-- Escape tunnel toward plaza sewers (risky shortcut — long walk)
	for i = 1, 12 do
		local tx = cx - 30 - i * 10
		MapUtil.Part({
			Name = "EscapeTunnel",
			Parent = folder,
			Size = Vector3.new(8, 7, 12),
			CFrame = CFrame.new(tx, y + 3, cz - 5),
			Color = Color3.fromRGB(35, 40, 45),
			Material = Enum.Material.Concrete,
			CanCollide = false,
			Transparency = 0.2,
		})
		MapUtil.Part({
			Name = "EscapeFloor",
			Parent = folder,
			Size = Vector3.new(7, 1, 11),
			CFrame = CFrame.new(tx, y - 0.5, cz - 5),
			Color = Color3.fromRGB(30, 35, 40),
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "EscapeWallL",
			Parent = folder,
			Size = Vector3.new(1, 6, 11),
			CFrame = CFrame.new(tx, y + 3, cz - 5) * CFrame.new(-3.5, 0, 0),
			Color = Color3.fromRGB(40, 35, 45),
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "EscapeWallR",
			Parent = folder,
			Size = Vector3.new(1, 6, 11),
			CFrame = CFrame.new(tx, y + 3, cz - 5) * CFrame.new(3.5, 0, 0),
			Color = Color3.fromRGB(40, 35, 45),
			CanCollide = true,
		})
	end
	local escapeExit = MapUtil.Part({
		Name = "EscapeExit",
		Parent = folder,
		Size = Vector3.new(8, 1, 8),
		CFrame = CFrame.new(cx - 160, y + 0.5, cz - 5),
		Color = CYAN,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(escapeExit, "ESCAPE → SURFACE", CYAN, 2, 28)
	local exitPrompt = MapUtil.Prompt(escapeExit, "BMEscape", "Climb Out", "Escape Tunnel", 12)
	exitPrompt.Triggered:Connect(function(player)
		local char = player.Character
		local hrp = char and char:FindFirstChild("HumanoidRootPart")
		if hrp and hrp:IsA("BasePart") then
			hrp.CFrame = CFrame.new(40, 5, 20) -- near plaza edge — still a chase risk
		end
	end)

	-- Surface alley prompt teleports down only at night (also stairs exist)
	local alley = world:FindFirstChild("BlackMarketAlleyDoor", true)
	if alley and alley:IsA("BasePart") then
		local p = MapUtil.Prompt(alley, "EnterBlackMarket", "Enter Black Market", "Suspicious Alley", 14)
		p.Enabled = false
		p.Triggered:Connect(function(player)
			local CycleService = require(script.Parent.CycleService)
			if not CycleService.IsNight() then
				return
			end
			local char = player.Character
			local hrp = char and char:FindFirstChild("HumanoidRootPart")
			if hrp and hrp:IsA("BasePart") then
				hrp.CFrame = CFrame.new(cx, y + 4, cz)
			end
		end)
	end

	return folder
end

return MapBlackMarket
