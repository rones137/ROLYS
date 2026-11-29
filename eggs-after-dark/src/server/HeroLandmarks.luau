--[[
	Hero landmarks matching docs/map-reference isometric board as closely as
	Roblox parts allow. Additive / rebuilds weak silhouettes at MasterLayout slots.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local MapUtil = require(script.Parent.MapUtil)
local Architect = require(script.Parent.Architect)
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local HeroLandmarks = {}

local GOLD = GameInfo.Theme.Gold
local CYAN = GameInfo.Theme.Cyan
local PURPLE = GameInfo.Theme.Purple
local MAGENTA = GameInfo.Theme.Magenta

local function neonSign(parent, cf, size, text, color)
	local bar = MapUtil.Part({
		Name = "NeonSign",
		Parent = parent,
		Size = size,
		CFrame = cf,
		Color = Color3.fromRGB(20, 22, 40),
		CanCollide = false,
	})
	local glow = MapUtil.Part({
		Name = "NeonGlow",
		Parent = parent,
		Size = size + Vector3.new(0.6, 0.6, 0.4),
		CFrame = cf,
		Color = color,
		Material = Enum.Material.Neon,
		Transparency = 0.35,
		CanCollide = false,
	})
	MapUtil.Label(bar, text, color, 0.2, math.clamp(size.Y * 4, 36, 56))
	MapUtil.Light(glow, color, 2.5, 40)
	return bar
end

----------------------------------------------------------------
-- Moat + bridges (concept: water ring separating plaza from districts)
----------------------------------------------------------------
function HeroLandmarks.Moat(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "Moat"
	folder.Parent = world
	local r = 118
	local segs = 36
	for i = 1, segs do
		local a = ((i - 0.5) / segs) * math.pi * 2
		local chord = 2 * r * math.sin(math.pi / segs) + 2
		MapUtil.Part({
			Name = "MoatWater",
			Parent = folder,
			Size = Vector3.new(chord, 2, 16),
			CFrame = CFrame.new(math.cos(a) * r, 0.2, math.sin(a) * r) * CFrame.Angles(0, -a, 0),
			Color = Color3.fromRGB(40, 90, 160),
			Material = Enum.Material.Glass,
			Transparency = 0.25,
			CanCollide = false,
		})
		MapUtil.Part({
			Name = "MoatBed",
			Parent = folder,
			Size = Vector3.new(chord, 3, 18),
			CFrame = CFrame.new(math.cos(a) * r, -1.5, math.sin(a) * r) * CFrame.Angles(0, -a, 0),
			Color = Color3.fromRGB(30, 50, 70),
			Material = Enum.Material.Slate,
			CanCollide = true,
		})
	end
	-- Four cardinal bridges over moat (roads pass here)
	local bridges = {
		{ 0, -118 },
		{ 0, 118 },
		{ 118, 0 },
		{ -118, 0 },
	}
	for i, b in bridges do
		local alongZ = math.abs(b[2]) > math.abs(b[1])
		MapUtil.Part({
			Name = "Bridge",
			Parent = folder,
			Size = if alongZ then Vector3.new(26, 1.4, 28) else Vector3.new(28, 1.4, 26),
			CFrame = CFrame.new(b[1], 1.4, b[2]),
			Color = Color3.fromRGB(120, 115, 130),
			Material = Enum.Material.Cobblestone,
			CanCollide = true,
		})
		-- Rail neon
		for _, side in { -1, 1 } do
			MapUtil.Part({
				Name = "BridgeRail",
				Parent = folder,
				Size = if alongZ then Vector3.new(0.6, 2, 28) else Vector3.new(28, 2, 0.6),
				CFrame = CFrame.new(b[1] + (if alongZ then side * 12 else 0), 2.8, b[2] + (if alongZ then 0 else side * 12)),
				Color = Color3.fromRGB(255, 170, 70),
				Material = Enum.Material.Neon,
				CanCollide = true,
				Transparency = 0.2,
			})
		end
	end
end

----------------------------------------------------------------
-- Fortress South Gate (concept: massive wall + orange glow arch)
----------------------------------------------------------------
function HeroLandmarks.SouthGate(world: Folder)
	local old = world:FindFirstChild("SouthernGate")
	if old then
		old:Destroy()
	end
	local gate = Instance.new("Folder")
	gate.Name = "SouthernGate"
	gate.Parent = world
	local z = MasterLayout.Arrival.SouthGate.Z

	-- Curtain wall
	MapUtil.Part({
		Name = "WallL",
		Parent = gate,
		Size = Vector3.new(70, 32, 14),
		CFrame = CFrame.new(-55, 17, z),
		Color = Color3.fromRGB(55, 58, 75),
		Material = Enum.Material.Brick,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "WallR",
		Parent = gate,
		Size = Vector3.new(70, 32, 14),
		CFrame = CFrame.new(55, 17, z),
		Color = Color3.fromRGB(55, 58, 75),
		Material = Enum.Material.Brick,
		CanCollide = true,
	})
	-- Twin towers
	for _, side in { -1, 1 } do
		MapUtil.Part({
			Name = "Tower",
			Parent = gate,
			Size = Vector3.new(18, 48, 18),
			CFrame = CFrame.new(side * 28, 25, z),
			Color = Color3.fromRGB(48, 50, 68),
			Material = Enum.Material.Brick,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "TowerCap",
			Parent = gate,
			Size = Vector3.new(20, 4, 20),
			CFrame = CFrame.new(side * 28, 50, z),
			Color = Color3.fromRGB(255, 160, 60),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		Architect.Lantern(gate, CFrame.new(side * 28, 0, z + 14), Color3.fromRGB(255, 180, 80))
	end
	-- Warm orange glowing arch opening
	MapUtil.Part({
		Name = "ArchTop",
		Parent = gate,
		Size = Vector3.new(36, 8, 14),
		CFrame = CFrame.new(0, 28, z),
		Color = Color3.fromRGB(55, 58, 75),
		CanCollide = true,
	})
	local glow = MapUtil.Part({
		Name = "ArchGlow",
		Parent = gate,
		Size = Vector3.new(32, 24, 2),
		CFrame = CFrame.new(0, 14, z),
		Color = Color3.fromRGB(255, 140, 50),
		Material = Enum.Material.Neon,
		Transparency = 0.35,
		CanCollide = false,
	})
	MapUtil.Light(glow, Color3.fromRGB(255, 150, 60), 4, 55)
	neonSign(gate, CFrame.new(0, 36, z - 8), Vector3.new(42, 8, 1.5), "EGG CITY", GOLD)

	local spawn = Instance.new("SpawnLocation")
	spawn.Name = "CitySpawn"
	spawn.Anchored = true
	spawn.Duration = 0
	spawn.Neutral = true
	spawn.Enabled = true
	spawn.Size = Vector3.new(18, 1, 18)
	spawn.CFrame = MasterLayout.CF(MasterLayout.Arrival.Spawn, 2.5)
	spawn.Color = Color3.fromRGB(255, 170, 80)
	spawn.Parent = gate
	MapUtil.Label(spawn, "SPAWN", Color3.fromRGB(255, 200, 120), 3, 32)
end

----------------------------------------------------------------
-- Circular elevated Night Market canopy (concept hero)
----------------------------------------------------------------
function HeroLandmarks.NightMarketCanopy(world: Folder)
	local buildings = world:FindFirstChild("Buildings")
	if not buildings then
		return
	end
	local nm = buildings:FindFirstChild("NightMarket")
	if not nm then
		return
	end
	local x, z = MasterLayout.Buildings.NightMarket.X, MasterLayout.Buildings.NightMarket.Z
	-- Raised circular deck
	MapUtil.Part({
		Name = "MarketDeck",
		Parent = nm,
		Size = Vector3.new(70, 2, 70),
		CFrame = CFrame.new(x, 8, z),
		Color = Color3.fromRGB(60, 40, 80),
		Material = Enum.Material.WoodPlanks,
		CanCollide = true,
	})
	-- Pink/purple neon canopy ring
	for i = 1, 24 do
		local a = (i / 24) * math.pi * 2
		MapUtil.Part({
			Name = "CanopySeg",
			Parent = nm,
			Size = Vector3.new(12, 1.2, 8),
			CFrame = CFrame.new(x + math.cos(a) * 32, 18, z + math.sin(a) * 32) * CFrame.Angles(0, -a, math.rad(18)),
			Color = if i % 2 == 0 then Color3.fromRGB(220, 80, 180) else Color3.fromRGB(140, 60, 220),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end
	MapUtil.Part({
		Name = "CanopyPeak",
		Parent = nm,
		Size = Vector3.new(24, 3, 24),
		CFrame = CFrame.new(x, 24, z),
		Color = Color3.fromRGB(200, 100, 255),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	neonSign(nm, CFrame.new(x, 14, z + 40), Vector3.new(36, 7, 1.5), "NIGHT MARKET", MAGENTA)
	-- Stairs up to deck from pad
	for step = 1, 8 do
		MapUtil.Part({
			Name = "MarketStair",
			Parent = nm,
			Size = Vector3.new(16, 0.6, 3),
			CFrame = CFrame.new(x, 1 + step * 0.9, z + 48 - step * 2.2),
			Color = Color3.fromRGB(70, 50, 90),
			CanCollide = true,
		})
	end
end

----------------------------------------------------------------
-- Emporium grand stairs + gold neon sign + columns
----------------------------------------------------------------
function HeroLandmarks.EmporiumFacade(world: Folder)
	local buildings = world:FindFirstChild("Buildings")
	local emp = buildings and buildings:FindFirstChild("EggEmporium")
	if not emp then
		return
	end
	local x, z = MasterLayout.Buildings.Emporium.X, MasterLayout.Buildings.Emporium.Z
	-- Wide stairs facing plaza (south of building = toward +Z from -160)
	for step = 1, 8 do
		MapUtil.Part({
			Name = "EmpStair",
			Parent = emp,
			Size = Vector3.new(36, 0.7, 4),
			CFrame = CFrame.new(x, 0.5 + step * 0.7, z + 40 - step * 2.5),
			Color = Color3.fromRGB(180, 175, 190),
			Material = Enum.Material.Marble,
			CanCollide = true,
		})
	end
	-- Front colonnade
	for i = -3, 3 do
		MapUtil.Part({
			Name = "EmpColumn",
			Parent = emp,
			Size = Vector3.new(3.5, 18, 3.5),
			CFrame = CFrame.new(x + i * 8, 12, z + 28),
			Color = Color3.fromRGB(235, 230, 245),
			Material = Enum.Material.Marble,
			CanCollide = true,
		})
	end
	neonSign(emp, CFrame.new(x, 28, z + 32), Vector3.new(48, 8, 2), "EGG EMPORIUM", GOLD)
	-- Lightning egg icon
	Architect.EggMesh(emp, CFrame.new(x, 36, z + 32), 2.2, Color3.fromRGB(255, 245, 255), Color3.fromRGB(180, 100, 255))
	MapUtil.Part({
		Name = "Bolt",
		Parent = emp,
		Size = Vector3.new(1.2, 6, 0.4),
		CFrame = CFrame.new(x, 40, z + 34) * CFrame.Angles(0, 0, math.rad(20)),
		Color = Color3.fromRGB(255, 230, 80),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	-- Warm window glow
	for i = -2, 2 do
		local w = MapUtil.Part({
			Name = "WarmWindow",
			Parent = emp,
			Size = Vector3.new(5, 5, 0.4),
			CFrame = CFrame.new(x + i * 10, 10, z + 27.5),
			Color = Color3.fromRGB(255, 180, 80),
			Material = Enum.Material.Neon,
			Transparency = 0.3,
			CanCollide = false,
		})
		MapUtil.Light(w, Color3.fromRGB(255, 170, 80), 1.5, 18)
	end
end

----------------------------------------------------------------
-- Sell kiosk: yellow roof + floating $
----------------------------------------------------------------
function HeroLandmarks.SellKiosk(world: Folder)
	local interactive = world:FindFirstChild("InteractiveObjects")
	if not interactive then
		return
	end
	local pad = interactive:FindFirstChild("SellPad")
	local x, z = MasterLayout.Economy.SellPad.X, MasterLayout.Economy.SellPad.Z
	if pad and pad:IsA("BasePart") then
		pad.Size = Vector3.new(18, 1.4, 14)
		pad.CFrame = CFrame.new(x, 1.8, z)
		pad.Color = Color3.fromRGB(255, 210, 60)
	end
	local kiosk = Instance.new("Folder")
	kiosk.Name = "SellKiosk"
	kiosk.Parent = world
	MapUtil.Part({
		Name = "Booth",
		Parent = kiosk,
		Size = Vector3.new(12, 8, 8),
		CFrame = CFrame.new(x, 6, z - 6),
		Color = Color3.fromRGB(60, 55, 40),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "YellowRoof",
		Parent = kiosk,
		Size = Vector3.new(16, 1.5, 12),
		CFrame = CFrame.new(x, 11, z - 6),
		Color = Color3.fromRGB(255, 210, 40),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	local dollar = MapUtil.Part({
		Name = "DollarSign",
		Parent = kiosk,
		Size = Vector3.new(6, 10, 1.5),
		CFrame = CFrame.new(x, 18, z),
		Color = GOLD,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Label(dollar, "$", GOLD, 0.2, 60)
	MapUtil.Light(dollar, GOLD, 3, 35)
	local base = dollar.CFrame
	TweenService:Create(dollar, TweenInfo.new(1.5, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), {
		CFrame = base * CFrame.new(0, 1.2, 0),
	}):Play()
end

----------------------------------------------------------------
-- Lab: tall green chem tubes (concept)
----------------------------------------------------------------
function HeroLandmarks.LabTubes(world: Folder)
	local buildings = world:FindFirstChild("Buildings")
	local lab = buildings and buildings:FindFirstChild("MutationLab")
	if not lab then
		return
	end
	local x, z = MasterLayout.Buildings.MutationLab.X, MasterLayout.Buildings.MutationLab.Z
	for i = -2, 2 do
		local tube = MapUtil.Part({
			Name = "ChemTube",
			Parent = lab,
			Size = Vector3.new(7, 28, 7),
			CFrame = CFrame.new(x + i * 10, 22, z - 8),
			Color = Color3.fromRGB(80, 255, 120),
			Material = Enum.Material.Glass,
			Transparency = 0.35,
			CanCollide = false,
		})
		MapUtil.Part({
			Name = "ChemLiquid",
			Parent = lab,
			Size = Vector3.new(5.5, 18, 5.5),
			CFrame = tube.CFrame * CFrame.new(0, -3, 0),
			Color = Color3.fromRGB(60, 255, 100),
			Material = Enum.Material.Neon,
			Transparency = 0.4,
			CanCollide = false,
		})
		MapUtil.Light(tube, Color3.fromRGB(80, 255, 120), 2, 28)
	end
	neonSign(lab, CFrame.new(x - 28, 14, z), Vector3.new(2, 8, 28), "MUTATION LAB", Color3.fromRGB(100, 255, 140))
end

----------------------------------------------------------------
-- Museum: stronger dome + red banners already partly done
----------------------------------------------------------------
function HeroLandmarks.MuseumDome(world: Folder)
	local buildings = world:FindFirstChild("Buildings")
	local museum = buildings and buildings:FindFirstChild("CollectionMuseum")
	if not museum then
		return
	end
	local x, z = MasterLayout.Buildings.Museum.X, MasterLayout.Buildings.Museum.Z
	MapUtil.Part({
		Name = "GrandDome",
		Parent = museum,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(36, 22, 36),
		CFrame = CFrame.new(x, 30, z),
		Color = Color3.fromRGB(255, 248, 230),
		Material = Enum.Material.Glass,
		Transparency = 0.3,
		CanCollide = false,
	})
	neonSign(museum, CFrame.new(x + 28, 14, z), Vector3.new(2, 7, 24), "MUSEUM", GOLD)
end

----------------------------------------------------------------
-- Black Market purple cat-mask neon (concept)
----------------------------------------------------------------
function HeroLandmarks.BlackMarketSign(world: Folder)
	local folder = world:FindFirstChild("BlackMarket")
	if not folder then
		return
	end
	local x, z = MasterLayout.BlackMarket.X, MasterLayout.BlackMarket.Z
	local mask = MapUtil.Part({
		Name = "CatMaskSign",
		Parent = folder,
		Size = Vector3.new(14, 12, 1.5),
		CFrame = CFrame.new(x - 35, 14, z),
		Color = Color3.fromRGB(160, 60, 255),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Label(mask, "CAT", Color3.fromRGB(255, 200, 255), 0.2, 40)
	MapUtil.Light(mask, Color3.fromRGB(160, 60, 255), 3.5, 40)
	neonSign(folder, CFrame.new(x - 35, 22, z), Vector3.new(18, 5, 1.2), "BLACK MARKET", Color3.fromRGB(200, 100, 255))
end

----------------------------------------------------------------
-- Path trees + island water rim
----------------------------------------------------------------
function HeroLandmarks.Landscaping(world: Folder)
	local deco = world:FindFirstChild("Decorations")
	if not deco then
		deco = Instance.new("Folder")
		deco.Name = "Decorations"
		deco.Parent = world
	end
	-- Trees along cardinal roads (outside walk width)
	local spots = {}
	for d = 130, 220, 25 do
		table.insert(spots, Vector3.new(14, 0, -d))
		table.insert(spots, Vector3.new(-14, 0, -d))
		table.insert(spots, Vector3.new(14, 0, d))
		table.insert(spots, Vector3.new(-14, 0, d))
		table.insert(spots, Vector3.new(d, 0, 14))
		table.insert(spots, Vector3.new(d, 0, -14))
		table.insert(spots, Vector3.new(-d, 0, 14))
		table.insert(spots, Vector3.new(-d, 0, -14))
	end
	for _, p in spots do
		MapUtil.Tree(deco, CFrame.new(p), 10 + (math.abs(p.X + p.Z) % 5))
	end

	-- Outer water / cliff island rim
	local rim = Instance.new("Folder")
	rim.Name = "IslandRim"
	rim.Parent = world
	for i = 1, 48 do
		local a = (i / 48) * math.pi * 2
		local r = 620
		MapUtil.Part({
			Name = "Ocean",
			Parent = rim,
			Size = Vector3.new(90, 4, 40),
			CFrame = CFrame.new(math.cos(a) * r, -1, math.sin(a) * r) * CFrame.Angles(0, -a, 0),
			Color = Color3.fromRGB(30, 70, 130),
			Material = Enum.Material.Glass,
			Transparency = 0.2,
			CanCollide = false,
		})
		if i % 3 == 0 then
			MapUtil.Part({
				Name = "Cliff",
				Parent = rim,
				Size = Vector3.new(40, 24, 20),
				CFrame = CFrame.new(math.cos(a) * 560, 10, math.sin(a) * 560) * CFrame.Angles(0, -a, 0),
				Color = Color3.fromRGB(55, 55, 65),
				Material = Enum.Material.Rock,
				CanCollide = true,
			})
		end
	end
end

----------------------------------------------------------------
-- Sky light-bridge beam from north toward Sky Nest
----------------------------------------------------------------
function HeroLandmarks.SkyBridge(world: Folder)
	local beam = MapUtil.Part({
		Name = "SkyLightBridge",
		Parent = world,
		Size = Vector3.new(12, 12, 180),
		CFrame = CFrame.new(0, 100, -410),
		Color = Color3.fromRGB(180, 120, 255),
		Material = Enum.Material.ForceField,
		Transparency = 0.65,
		CanCollide = false,
	})
	MapUtil.Light(beam, Color3.fromRGB(180, 120, 255), 2, 50)
	-- Purple banners hanging under sky island
	local sky = world:FindFirstChild("SkyNest")
	if sky then
		for i = -2, 2 do
			MapUtil.Part({
				Name = "SkyBanner",
				Parent = sky,
				Size = Vector3.new(4, 40, 0.4),
				CFrame = CFrame.new(i * 10, 160, -500),
				Color = Color3.fromRGB(140, 60, 200),
				Material = Enum.Material.Fabric,
				CanCollide = false,
			})
		end
	end
end

function HeroLandmarks.Apply(world: Folder)
	print("[EggsAfterDark] HeroLandmarks pass…")
	pcall(HeroLandmarks.Moat, world)
	pcall(HeroLandmarks.SouthGate, world)
	pcall(HeroLandmarks.NightMarketCanopy, world)
	pcall(HeroLandmarks.EmporiumFacade, world)
	pcall(HeroLandmarks.SellKiosk, world)
	pcall(HeroLandmarks.LabTubes, world)
	pcall(HeroLandmarks.MuseumDome, world)
	pcall(HeroLandmarks.BlackMarketSign, world)
	pcall(HeroLandmarks.Landscaping, world)
	pcall(HeroLandmarks.SkyBridge, world)
	print("[EggsAfterDark] HeroLandmarks done")
end

return HeroLandmarks
