-- Sky Nest, sewers, secrets, ambient decorations.

local MapUtil = require(script.Parent.MapUtil)

local MapExtras = {}

local GOLD = Color3.fromRGB(255, 200, 70)
local CYAN = Color3.fromRGB(80, 220, 255)
local PURPLE = Color3.fromRGB(160, 90, 255)
local MAGENTA = Color3.fromRGB(255, 60, 180)
local ROCK = Color3.fromRGB(90, 90, 100)
local GRASS = Color3.fromRGB(70, 150, 85)

function MapExtras.BuildSkyNest(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "SkyNest"
	folder.Parent = world

	local cx, cy, cz = 0, 200, -500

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
	MapUtil.Label(dragon:FindFirstChild("Head") :: BasePart, "SLEEPING DRAGON — DO NOT WAKE", PURPLE, 6, 36)
	-- Sleeping Zzz particles
	do
		local head = dragon:FindFirstChild("Head")
		if head and head:IsA("BasePart") then
			local att = Instance.new("Attachment")
			att.Parent = head
			local zzz = Instance.new("ParticleEmitter")
			zzz.Name = "SleepZzz"
			zzz.Rate = 3
			zzz.Lifetime = NumberRange.new(2, 3)
			zzz.Speed = NumberRange.new(1, 2)
			zzz.Size = NumberSequence.new(0.6, 0.1)
			zzz.Color = ColorSequence.new(PURPLE)
			zzz.LightEmission = 0.6
			zzz.Parent = att
		end
	end

	-- Extra floating satellite islands
	for i = 1, 3 do
		local a = (i / 3) * math.pi * 2
		local ix = cx + math.cos(a) * 70
		local iz = cz + math.sin(a) * 55
		MapUtil.Part({
			Name = "SatelliteIsland",
			Parent = folder,
			Size = Vector3.new(28, 8, 22),
			CFrame = CFrame.new(ix, cy - 5, iz),
			Color = Color3.fromRGB(70, 140, 80),
			Material = Enum.Material.Grass,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "SatelliteRock",
			Parent = folder,
			Size = Vector3.new(30, 12, 24),
			CFrame = CFrame.new(ix, cy - 14, iz),
			Color = Color3.fromRGB(90, 90, 100),
			Material = Enum.Material.Rock,
			CanCollide = true,
		})
		MapUtil.EggShape(folder, CFrame.new(ix, cy + 2, iz), 1.2, GOLD)
		-- Mini bridge toward main island
		MapUtil.Part({
			Name = "SkyBridgeMini",
			Parent = folder,
			Size = Vector3.new(6, 1, 35),
			CFrame = CFrame.lookAt(Vector3.new(ix, cy + 8, iz), Vector3.new(cx, cy + 8, cz)),
			Color = Color3.fromRGB(160, 140, 100),
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
	end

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
		CFrame = CFrame.new(0, 1.5, -320),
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
			hrp.CFrame = CFrame.new(0, 5, -320)
		end
	end)

	-- Event-only bridge (mostly invisible until Sky Nest event)
	local bridge = MapUtil.Part({
		Name = "EventBridge",
		Parent = folder,
		Size = Vector3.new(10, 1.5, 80),
		CFrame = CFrame.new(0, 35, -300),
		Color = GOLD,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.85,
	})
	bridge:SetAttribute("EventBridge", true)

	-- Hidden treasure room under island (hollow)
	MapUtil.Part({
		Name = "DragonCaveShell",
		Parent = folder,
		Size = Vector3.new(24, 12, 20),
		CFrame = CFrame.new(cx - 15, cy - 5, cz - 10),
		Color = Color3.fromRGB(40, 30, 60),
		CanCollide = false,
		Transparency = 0.2,
	})
	MapUtil.Part({
		Name = "DragonCave",
		Parent = folder,
		Size = Vector3.new(20, 1, 16),
		CFrame = CFrame.new(cx - 15, cy - 10, cz - 10),
		Color = Color3.fromRGB(35, 25, 50),
		CanCollide = true,
	})
	local treasure = MapUtil.EggShape(folder, CFrame.new(cx - 15, cy - 7, cz - 10), 2, GOLD, Color3.fromRGB(255, 240, 180))
	treasure.Name = "HiddenEgg_DragonCave"
	if treasure.PrimaryPart then
		treasure.PrimaryPart:SetAttribute("SecretId", "DragonCave")
	end
	MapUtil.Prompt(treasure.PrimaryPart :: BasePart, "ClaimSecret", "Claim", "Dragon Cave", 12)

	-- Crystal side cave on sky nest (hollow)
	MapUtil.Part({
		Name = "SkyCrystalCaveShell",
		Parent = folder,
		Size = Vector3.new(16, 10, 18),
		CFrame = CFrame.new(cx + 30, cy + 14, cz - 20),
		Color = Color3.fromRGB(50, 40, 90),
		CanCollide = false,
		Transparency = 0.25,
	})
	MapUtil.Part({
		Name = "SkyCrystalCave",
		Parent = folder,
		Size = Vector3.new(14, 1, 16),
		CFrame = CFrame.new(cx + 30, cy + 9, cz - 20),
		Color = Color3.fromRGB(45, 35, 80),
		CanCollide = true,
	})

	MapUtil.SignPost(folder, CFrame.new(10, 1, -310), "SKY NEST ↑", GOLD)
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
		-- Visual shell only (non-colliding) so players walk the floor
		MapUtil.Part({
			Name = "Tunnel" .. i,
			Parent = folder,
			Size = t[2],
			CFrame = t[1],
			Color = Color3.fromRGB(55, 55, 60),
			Material = Enum.Material.Concrete,
			CanCollide = false,
			Transparency = 0.15,
		})
		-- Walkable floor + side walls
		MapUtil.Part({
			Name = "TunnelFloor" .. i,
			Parent = folder,
			Size = Vector3.new(t[2].X - 2, 1, t[2].Z - 2),
			CFrame = t[1] * CFrame.new(0, -t[2].Y / 2 + 1, 0),
			Color = Color3.fromRGB(40, 45, 50),
			CanCollide = true,
		})
		if t[2].X > t[2].Z then
			MapUtil.Part({
				Name = "TunnelWallN",
				Parent = folder,
				Size = Vector3.new(t[2].X, t[2].Y - 2, 1),
				CFrame = t[1] * CFrame.new(0, 0, -t[2].Z / 2 + 0.5),
				Color = Color3.fromRGB(50, 50, 55),
				CanCollide = true,
			})
			MapUtil.Part({
				Name = "TunnelWallS",
				Parent = folder,
				Size = Vector3.new(t[2].X, t[2].Y - 2, 1),
				CFrame = t[1] * CFrame.new(0, 0, t[2].Z / 2 - 0.5),
				Color = Color3.fromRGB(50, 50, 55),
				CanCollide = true,
			})
		else
			MapUtil.Part({
				Name = "TunnelWallW",
				Parent = folder,
				Size = Vector3.new(1, t[2].Y - 2, t[2].Z),
				CFrame = t[1] * CFrame.new(-t[2].X / 2 + 0.5, 0, 0),
				Color = Color3.fromRGB(50, 50, 55),
				CanCollide = true,
			})
			MapUtil.Part({
				Name = "TunnelWallE",
				Parent = folder,
				Size = Vector3.new(1, t[2].Y - 2, t[2].Z),
				CFrame = t[1] * CFrame.new(t[2].X / 2 - 0.5, 0, 0),
				Color = Color3.fromRGB(50, 50, 55),
				CanCollide = true,
			})
		end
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

	-- Walkable stair wells (not instant teleports) + optional hatch prompt
	-- Prompt: behind Black Market, near Museum, southern road edge (+ BM link)
	local entrances = {
		{ Name = "SewerEntrance_NightMarket", Pos = Vector3.new(15, 1.5, 130), Dir = Vector3.new(0, 0, -1), Dest = CFrame.new(0, y + 2, 60) },
		{ Name = "SewerEntrance_Museum", Pos = Vector3.new(-130, 1.5, 15), Dir = Vector3.new(1, 0, 0), Dest = CFrame.new(-80, y + 2, 0) },
		{ Name = "SewerEntrance_Outer", Pos = Vector3.new(0, 1.5, 200), Dir = Vector3.new(0, 0, -1), Dest = CFrame.new(0, y + 2, 0) },
		{ Name = "SewerEntrance_BlackMarket", Pos = Vector3.new(145, 1.5, 40), Dir = Vector3.new(-1, 0, 0), Dest = CFrame.new(80, y + 2, -40) },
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
		-- Stairs down
		for step = 1, 12 do
			MapUtil.Part({
				Name = "SewerStair",
				Parent = folder,
				Size = Vector3.new(7, 0.5, 3),
				CFrame = CFrame.new(e.Pos + e.Dir * (step * 2) + Vector3.new(0, -step * 1.4, 0)),
				Color = Color3.fromRGB(50, 55, 60),
				Material = Enum.Material.Concrete,
				CanCollide = true,
			})
		end
		local p = MapUtil.Prompt(hatch, "EnterSewer", "Drop In", "Sewer Hatch", 12)
		local dest = e.Dest
		p.Triggered:Connect(function(player)
			local char = player.Character
			local hrp = char and char:FindFirstChild("HumanoidRootPart")
			if hrp and hrp:IsA("BasePart") then
				hrp.CFrame = dest
			end
		end)
	end

	-- Rats (roaming)
	for i = 1, 6 do
		local rat = MapUtil.Part({
			Name = "Rat",
			Parent = folder,
			Size = Vector3.new(1.5, 0.8, 2.5),
			CFrame = CFrame.new(math.cos(i) * 30, y - 2, math.sin(i) * 20),
			Color = Color3.fromRGB(60, 50, 45),
			CanCollide = false,
		})
		rat:SetAttribute("RatIndex", i)
		MapUtil.Label(rat, "rat", Color3.fromRGB(180, 160, 140), 1.5, 18)
	end
	task.spawn(function()
		local t = 0
		while folder.Parent do
			t += 0.05
			for _, rat in folder:GetChildren() do
				if rat.Name == "Rat" and rat:IsA("BasePart") then
					local i = rat:GetAttribute("RatIndex") or 1
					local a = t * 0.35 + i
					rat.CFrame = CFrame.new(math.cos(a) * (25 + i * 3), y - 2, math.sin(a * 0.7) * (18 + i * 2))
						* CFrame.Angles(0, -a + math.pi / 2, 0)
				end
			end
			task.wait(0.08)
		end
	end)

	-- Trap plate
	local trap = MapUtil.Part({
		Name = "SewerTrap",
		Parent = folder,
		Size = Vector3.new(10, 0.5, 10),
		CFrame = CFrame.new(-30, y - 3.5, 20),
		Color = Color3.fromRGB(80, 20, 20),
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(trap, "UNSTABLE FLOOR", Color3.fromRGB(255, 80, 80), 2, 24)
	trap.Touched:Connect(function(hit)
		local char = hit.Parent
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.WalkSpeed = 8
			task.delay(2, function()
				if hum.Parent then
					hum.WalkSpeed = 16
				end
			end)
		end
	end)

	-- Locked door dead-end
	MapUtil.Part({
		Name = "LockedDoor",
		Parent = folder,
		Size = Vector3.new(8, 9, 1),
		CFrame = CFrame.new(-60, y, -40),
		Color = Color3.fromRGB(30, 30, 35),
		Material = Enum.Material.Metal,
		CanCollide = true,
	})
	MapUtil.Label(folder:FindFirstChild("LockedDoor") :: BasePart, "LOCKED", Color3.fromRGB(150, 150, 160), 5, 28)

	-- Tag golden chest as secret
	chest:SetAttribute("SecretId", "SewerChest")
	MapUtil.Prompt(chest, "ClaimSecret", "Open Chest", "Golden Chest", 10)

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
	local devEgg = MapUtil.EggShape(secrets, CFrame.new(-150, 4, -30), 1.5, Color3.fromRGB(255, 100, 200))
	devEgg.Name = "HiddenEgg_Dev"
	MapUtil.ClueTrail(secrets, {
		Vector3.new(-115, 1.3, -20),
		Vector3.new(-130, 1.3, -25),
		Vector3.new(-145, 1.3, -28),
	}, Color3.fromRGB(255, 120, 200), "…?")

	-- Rooftop egg on emporium area (+ ladder clue)
	local roofEgg = MapUtil.EggShape(secrets, CFrame.new(0, 28, -115), 1.2, GOLD)
	roofEgg.Name = "HiddenEgg_Rooftop"
	for step = 1, 10 do
		MapUtil.Part({
			Name = "RoofLadder",
			Parent = secrets,
			Size = Vector3.new(3, 0.4, 1.5),
			CFrame = CFrame.new(12, 2 + step * 2.4, -90 - step * 2),
			Color = Color3.fromRGB(90, 90, 100),
			Material = Enum.Material.Metal,
			CanCollide = true,
		})
	end
	MapUtil.ClueTrail(secrets, {
		Vector3.new(10, 1.3, -85),
		Vector3.new(12, 8, -95),
		Vector3.new(8, 18, -105),
	}, GOLD, "UP ↑")

	-- Abandoned nest marker in forest (extra)
	local abandoned = MapUtil.Part({
		Name = "AbandonedNest",
		Parent = secrets,
		Size = Vector3.new(10, 2, 10),
		CFrame = CFrame.new(-320, 2, -200),
		Color = Color3.fromRGB(120, 90, 50),
		Material = Enum.Material.Grass,
		CanCollide = true,
	})
	abandoned:SetAttribute("SecretId", "AbandonedNest")
	MapUtil.Label(abandoned, "ABANDONED NEST", Color3.fromRGB(200, 180, 120), 3, 28)
	MapUtil.Prompt(abandoned, "ClaimSecret", "Search Nest", "Abandoned", 12)
	MapUtil.ClueTrail(secrets, {
		Vector3.new(-280, 1.3, -210),
		Vector3.new(-300, 1.3, -205),
		Vector3.new(-315, 1.3, -200),
	}, Color3.fromRGB(180, 220, 120), "nest…")

	-- Alley secret NPC spot
	local alley = MapUtil.Part({
		Name = "SecretAlley",
		Parent = secrets,
		Size = Vector3.new(8, 8, 20),
		CFrame = CFrame.new(40, 4, 100),
		Color = Color3.fromRGB(35, 25, 45),
		CanCollide = true,
	})
	alley:SetAttribute("SecretId", "SecretNPC")
	MapUtil.Label(alley, "??? NPC", PURPLE, 5, 28)
	MapUtil.Prompt(alley, "ClaimSecret", "Talk", "Shadow Figure", 12)
	MapUtil.ClueTrail(secrets, {
		Vector3.new(20, 1.3, 100),
		Vector3.new(30, 1.3, 100),
		Vector3.new(38, 1.3, 100),
	}, PURPLE, "psst")

	-- Lighthouse / dragon / BM / sewer clue crumbs (point toward known secrets)
	MapUtil.ClueTrail(secrets, {
		Vector3.new(280, 1.3, 220),
		Vector3.new(300, 1.3, 240),
		Vector3.new(310, 1.3, 250),
	}, CYAN, "vault?")
	MapUtil.ClueTrail(secrets, {
		Vector3.new(0, 42, -310),
		Vector3.new(-8, 50, -320),
		Vector3.new(-15, 55, -325),
	}, GOLD, "cave")
	MapUtil.ClueTrail(secrets, {
		Vector3.new(120, 1.3, 30),
		Vector3.new(130, 1.3, 28),
		Vector3.new(135, -10, 35),
	}, MAGENTA, "risk")
	MapUtil.ClueTrail(secrets, {
		Vector3.new(0, 1.3, 195),
		Vector3.new(10, -5, 100),
		Vector3.new(30, -14, 50),
	}, GOLD, "chest")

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
