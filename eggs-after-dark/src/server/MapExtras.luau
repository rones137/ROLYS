-- Sky Nest, sewers, secrets, ambient decorations.

local MapUtil = require(script.Parent.MapUtil)

local MapExtras = {}

local GOLD = Color3.fromRGB(255, 200, 70)
local CYAN = Color3.fromRGB(80, 220, 255)
local PURPLE = Color3.fromRGB(160, 90, 255)
local ROCK = Color3.fromRGB(90, 90, 100)
local GRASS = Color3.fromRGB(70, 150, 85)

function MapExtras.BuildSkyNest(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "SkyNest"
	folder.Parent = world

	local cx, cy, cz = 0, 70, -330

	-- Floating island body
	MapUtil.Part({
		Name = "IslandCore",
		Parent = folder,
		Size = Vector3.new(90, 18, 70),
		CFrame = CFrame.new(cx, cy, cz),
		Color = ROCK,
		Material = Enum.Material.Rock,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "IslandGrass",
		Parent = folder,
		Size = Vector3.new(88, 2, 68),
		CFrame = CFrame.new(cx, cy + 10, cz),
		Color = GRASS,
		Material = Enum.Material.Grass,
		CanCollide = true,
	})
	-- Underside spikes
	for i = 1, 8 do
		local a = (i / 8) * math.pi * 2
		MapUtil.Wedge({
			Name = "RockSpike",
			Parent = folder,
			Size = Vector3.new(12, 20, 12),
			CFrame = CFrame.new(cx + math.cos(a) * 30, cy - 15, cz + math.sin(a) * 22)
				* CFrame.Angles(math.rad(180), a, 0),
			Color = ROCK,
			Material = Enum.Material.Rock,
			CanCollide = false,
		})
	end

	-- Clouds below
	for i = 1, 10 do
		local a = (i / 10) * math.pi * 2
		MapUtil.Part({
			Name = "Cloud",
			Parent = folder,
			Size = Vector3.new(20, 6, 14),
			CFrame = CFrame.new(cx + math.cos(a) * 50, cy - 25, cz + math.sin(a) * 40),
			Color = Color3.fromRGB(230, 230, 245),
			Material = Enum.Material.SmoothPlastic,
			CanCollide = false,
			Transparency = 0.35,
		})
	end

	-- Waterfalls
	for _, side in { -1, 1 } do
		local fall = MapUtil.Part({
			Name = "Waterfall",
			Parent = folder,
			Size = Vector3.new(6, 40, 2),
			CFrame = CFrame.new(cx + side * 40, cy - 10, cz),
			Color = CYAN,
			Material = Enum.Material.Glass,
			Transparency = 0.45,
			CanCollide = false,
		})
		local att = Instance.new("Attachment")
		att.Parent = fall
		local pe = Instance.new("ParticleEmitter")
		pe.Rate = 20
		pe.Lifetime = NumberRange.new(1, 2)
		pe.Speed = NumberRange.new(8, 14)
		pe.Size = NumberSequence.new(0.4, 0)
		pe.Color = ColorSequence.new(CYAN)
		pe.Parent = att
	end

	-- Golden trees
	for i = 1, 6 do
		local a = (i / 6) * math.pi * 2
		local trunk = MapUtil.Part({
			Name = "GoldTrunk",
			Parent = folder,
			Size = Vector3.new(1.5, 12, 1.5),
			CFrame = CFrame.new(cx + math.cos(a) * 25, cy + 16, cz + math.sin(a) * 20),
			Color = Color3.fromRGB(120, 80, 40),
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "GoldCanopy",
			Parent = folder,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(10, 10, 10),
			CFrame = CFrame.new(cx + math.cos(a) * 25, cy + 24, cz + math.sin(a) * 20),
			Color = GOLD,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.25,
		})
	end

	-- Giant nests + egg
	MapUtil.Part({
		Name = "GiantNest",
		Parent = folder,
		Size = Vector3.new(22, 3, 22),
		CFrame = CFrame.new(cx, cy + 12, cz),
		Color = Color3.fromRGB(140, 100, 50),
		Material = Enum.Material.Grass,
		CanCollide = true,
	})
	MapUtil.EggShape(folder, CFrame.new(cx, cy + 18, cz), 3.5, Color3.fromRGB(255, 240, 200), GOLD).Name = "LegendaryEggDisplay"

	-- Dragon statue
	local dragon = Instance.new("Model")
	dragon.Name = "DragonStatue"
	dragon.Parent = folder
	MapUtil.Part({
		Name = "Body",
		Parent = dragon,
		Size = Vector3.new(12, 8, 28),
		CFrame = CFrame.new(cx - 25, cy + 16, cz + 10),
		Color = Color3.fromRGB(60, 40, 90),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "Head",
		Parent = dragon,
		Size = Vector3.new(8, 6, 10),
		CFrame = CFrame.new(cx - 25, cy + 20, cz + 28),
		Color = Color3.fromRGB(80, 50, 110),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "WingL",
		Parent = dragon,
		Size = Vector3.new(20, 1, 12),
		CFrame = CFrame.new(cx - 40, cy + 20, cz + 10) * CFrame.Angles(0, 0, math.rad(25)),
		Color = PURPLE,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.3,
	})
	MapUtil.Part({
		Name = "WingR",
		Parent = dragon,
		Size = Vector3.new(20, 1, 12),
		CFrame = CFrame.new(cx - 10, cy + 20, cz + 10) * CFrame.Angles(0, 0, math.rad(-25)),
		Color = PURPLE,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.3,
	})
	MapUtil.Label(dragon:FindFirstChild("Head") :: BasePart, "SLEEPING DRAGON", PURPLE, 6, 36)

	-- Ancient ruins
	for i = 1, 5 do
		MapUtil.Part({
			Name = "RuinPillar",
			Parent = folder,
			Size = Vector3.new(3, 14, 3),
			CFrame = CFrame.new(cx + 20 + i * 5, cy + 17, cz - 15),
			Color = Color3.fromRGB(160, 150, 140),
			Material = Enum.Material.Concrete,
			CanCollide = true,
		})
	end

	-- Crystal formations
	for i = 1, 6 do
		local a = (i / 6) * math.pi * 2
		MapUtil.Part({
			Name = "SkyCrystal",
			Parent = folder,
			Size = Vector3.new(3, 10, 3),
			CFrame = CFrame.new(cx + math.cos(a) * 35, cy + 16, cz + math.sin(a) * 28),
			Color = CYAN,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end

	-- Launch pad access on ground
	local pad = MapUtil.Part({
		Name = "SkyLaunchPad",
		Parent = folder,
		Size = Vector3.new(16, 1.5, 16),
		CFrame = CFrame.new(0, 1.5, -280),
		Color = GOLD,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(pad, "SKY NEST LAUNCH", GOLD, 4, 40)
	pad:SetAttribute("TeleportTo", "SkyNest")
	local prompt = MapUtil.Prompt(pad, "SkyLaunchPrompt", "Launch to Sky Nest", "Launch Pad", 14)
	prompt.Triggered:Connect(function(player)
		local char = player.Character
		local hrp = char and char:FindFirstChild("HumanoidRootPart")
		if hrp and hrp:IsA("BasePart") then
			hrp.CFrame = CFrame.new(cx, cy + 16, cz)
		end
	end)

	-- Return pad
	local ret = MapUtil.Part({
		Name = "SkyReturnPad",
		Parent = folder,
		Size = Vector3.new(12, 1.5, 12),
		CFrame = CFrame.new(cx + 30, cy + 12, cz),
		Color = CYAN,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(ret, "RETURN TO CITY", CYAN, 3, 32)
	local retPrompt = MapUtil.Prompt(ret, "SkyReturnPrompt", "Return", "City", 12)
	retPrompt.Triggered:Connect(function(player)
		local char = player.Character
		local hrp = char and char:FindFirstChild("HumanoidRootPart")
		if hrp and hrp:IsA("BasePart") then
			hrp.CFrame = CFrame.new(0, 5, -280)
		end
	end)

	MapUtil.SignPost(folder, CFrame.new(10, 1, -270), "SKY NEST ↑", GOLD)
	return folder
end

function MapExtras.BuildSewers(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "Sewers"
	folder.Parent = world

	local y = -18

	-- Main tunnels (cross under city)
	local tunnels = {
		-- East-west under museum <-> night market path
		{ CFrame.new(0, y, 0), Vector3.new(200, 10, 12) },
		{ CFrame.new(0, y, 60), Vector3.new(12, 10, 140) },
		{ CFrame.new(-80, y, 0), Vector3.new(12, 10, 100) },
		{ CFrame.new(80, y, -40), Vector3.new(12, 10, 80) },
	}
	for i, t in tunnels do
		MapUtil.Part({
			Name = "Tunnel" .. i,
			Parent = folder,
			Size = t[2],
			CFrame = t[1],
			Color = Color3.fromRGB(55, 55, 60),
			Material = Enum.Material.Concrete,
			CanCollide = true,
		})
		-- Walkable floor inset
		MapUtil.Part({
			Name = "TunnelFloor" .. i,
			Parent = folder,
			Size = Vector3.new(t[2].X - 2, 1, t[2].Z - 2),
			CFrame = t[1] * CFrame.new(0, -t[2].Y / 2 + 1, 0),
			Color = Color3.fromRGB(40, 45, 50),
			CanCollide = true,
		})
		-- Water channel
		MapUtil.Part({
			Name = "Channel" .. i,
			Parent = folder,
			Size = Vector3.new(math.min(4, t[2].X - 4), 0.5, math.min(t[2].Z - 4, 40)),
			CFrame = t[1] * CFrame.new(0, -t[2].Y / 2 + 1.5, 0),
			Color = Color3.fromRGB(40, 80, 90),
			Material = Enum.Material.Glass,
			Transparency = 0.4,
			CanCollide = false,
		})
	end

	-- Pipes / lamps / grates
	for i = 1, 12 do
		local a = (i / 12) * math.pi * 2
		MapUtil.Part({
			Name = "Pipe",
			Parent = folder,
			Size = Vector3.new(2, 2, 16),
			CFrame = CFrame.new(math.cos(a) * 40, y + 3, math.sin(a) * 30),
			Color = Color3.fromRGB(70, 80, 70),
			Material = Enum.Material.Metal,
			CanCollide = false,
		})
		local lamp = MapUtil.Part({
			Name = "SewerLamp",
			Parent = folder,
			Size = Vector3.new(1.5, 1, 1.5),
			CFrame = CFrame.new(math.cos(a) * 50, y + 4, math.sin(a) * 20),
			Color = Color3.fromRGB(200, 180, 100),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		MapUtil.Light(lamp, Color3.fromRGB(255, 220, 140), 1, 18)
	end

	-- Rooms + chests
	MapUtil.Part({
		Name = "SecretRoom",
		Parent = folder,
		Size = Vector3.new(20, 10, 20),
		CFrame = CFrame.new(40, y, 40),
		Color = Color3.fromRGB(45, 45, 50),
		CanCollide = true,
	})
	local chest = MapUtil.Part({
		Name = "GoldenChest",
		Parent = folder,
		Size = Vector3.new(4, 3, 3),
		CFrame = CFrame.new(40, y - 2, 40),
		Color = GOLD,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(chest, "GOLDEN SEWER CHEST", GOLD, 3, 28)

	-- Dead end
	MapUtil.Part({
		Name = "DeadEnd",
		Parent = folder,
		Size = Vector3.new(12, 10, 12),
		CFrame = CFrame.new(-60, y, -40),
		Color = Color3.fromRGB(35, 35, 40),
		CanCollide = true,
	})

	-- Entrances (teleport pads at surface)
	local entrances = {
		{ Name = "SewerEntrance_NightMarket", Pos = Vector3.new(15, 1.5, 130), Dest = CFrame.new(0, y + 2, 60) },
		{ Name = "SewerEntrance_Museum", Pos = Vector3.new(-130, 1.5, 15), Dest = CFrame.new(-80, y + 2, 0) },
		{ Name = "SewerEntrance_Outer", Pos = Vector3.new(0, 1.5, 200), Dest = CFrame.new(0, y + 2, 0) },
	}
	for _, e in entrances do
		local hatch = MapUtil.Part({
			Name = e.Name,
			Parent = folder,
			Size = Vector3.new(8, 0.6, 8),
			CFrame = CFrame.new(e.Pos),
			Color = Color3.fromRGB(40, 40, 45),
			Material = Enum.Material.Metal,
			CanCollide = true,
		})
		MapUtil.Label(hatch, "SEWER ENTRANCE", Color3.fromRGB(160, 160, 170), 2, 24)
		local p = MapUtil.Prompt(hatch, "EnterSewer", "Enter Sewers", "Hatch", 12)
		local dest = e.Dest
		p.Triggered:Connect(function(player)
			local char = player.Character
			local hrp = char and char:FindFirstChild("HumanoidRootPart")
			if hrp and hrp:IsA("BasePart") then
				hrp.CFrame = dest
			end
		end)
	end

	-- Exit pad underground
	local exitPad = MapUtil.Part({
		Name = "SewerExit",
		Parent = folder,
		Size = Vector3.new(8, 1, 8),
		CFrame = CFrame.new(0, y - 3, 0),
		Color = CYAN,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(exitPad, "EXIT TO SURFACE", CYAN, 2, 28)
	local exitP = MapUtil.Prompt(exitPad, "ExitSewer", "Exit", "Surface", 12)
	exitP.Triggered:Connect(function(player)
		local char = player.Character
		local hrp = char and char:FindFirstChild("HumanoidRootPart")
		if hrp and hrp:IsA("BasePart") then
			hrp.CFrame = CFrame.new(0, 5, 200)
		end
	end)

	return folder
end

function MapExtras.BuildSecretsAndDecor(world: Folder)
	local secrets = Instance.new("Folder")
	secrets.Name = "Secrets"
	secrets.Parent = world

	-- Developer room behind museum
	local room = MapUtil.Part({
		Name = "DevRoom",
		Parent = secrets,
		Size = Vector3.new(16, 10, 16),
		CFrame = CFrame.new(-150, 5, -30),
		Color = Color3.fromRGB(30, 30, 50),
		CanCollide = true,
	})
	MapUtil.Label(room, "DEV ROOM — THANKS FOR PLAYING", GOLD, 6, 36)
	MapUtil.EggShape(secrets, CFrame.new(-150, 4, -30), 1.5, Color3.fromRGB(255, 100, 200)).Name = "HiddenEgg_Dev"

	-- Rooftop egg on emporium area
	MapUtil.EggShape(secrets, CFrame.new(0, 28, -115), 1.2, GOLD).Name = "HiddenEgg_Rooftop"

	-- Alley secret NPC spot
	MapUtil.Part({
		Name = "SecretAlley",
		Parent = secrets,
		Size = Vector3.new(8, 8, 20),
		CFrame = CFrame.new(40, 4, 100),
		Color = Color3.fromRGB(35, 25, 45),
		CanCollide = true,
	})
	MapUtil.Label(secrets:FindFirstChild("SecretAlley") :: BasePart, "???", PURPLE, 5, 28)

	local decor = Instance.new("Folder")
	decor.Name = "Decorations"
	decor.Parent = world

	-- Vending / trash / benches around ring
	for i = 1, 16 do
		local a = (i / 16) * math.pi * 2
		local r = 160
		MapUtil.Part({
			Name = "TrashBin",
			Parent = decor,
			Size = Vector3.new(2, 3, 2),
			CFrame = CFrame.new(math.cos(a) * r, 2.2, math.sin(a) * r),
			Color = Color3.fromRGB(50, 120, 80),
			CanCollide = true,
		})
		if i % 2 == 0 then
			MapUtil.Part({
				Name = "Vending",
				Parent = decor,
				Size = Vector3.new(3, 5, 2),
				CFrame = CFrame.new(math.cos(a + 0.1) * (r + 8), 3.5, math.sin(a + 0.1) * (r + 8)),
				Color = Color3.fromRGB(200, 60, 80),
				CanCollide = true,
			})
		end
	end

	-- Ambient FX folder
	local fx = Instance.new("Folder")
	fx.Name = "AmbientFX"
	fx.Parent = decor
	local anchor = MapUtil.Part({
		Name = "CityFireflyAnchor",
		Parent = fx,
		Size = Vector3.new(1, 1, 1),
		CFrame = CFrame.new(0, 10, 0),
		Transparency = 1,
		CanCollide = false,
	})
	local att = Instance.new("Attachment")
	att.Parent = anchor
	local fireflies = Instance.new("ParticleEmitter")
	fireflies.Name = "Fireflies"
	fireflies.Enabled = false
	fireflies.Rate = 10
	fireflies.Lifetime = NumberRange.new(2, 4)
	fireflies.Speed = NumberRange.new(0.5, 1.5)
	fireflies.Size = NumberSequence.new(0.2, 0)
	fireflies.Color = ColorSequence.new(GOLD)
	fireflies.LightEmission = 1
	fireflies.Parent = att

	return secrets, decor
end

function MapExtras.BuildAll(world: Folder)
	MapExtras.BuildSkyNest(world)
	MapExtras.BuildSewers(world)
	MapExtras.BuildSecretsAndDecor(world)
end

return MapExtras
