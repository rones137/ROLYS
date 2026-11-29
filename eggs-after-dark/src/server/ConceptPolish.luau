--[[
	Concept-art polish pass — landmark silhouettes from docs/map-reference/.
	Runs AFTER core map build. Additive only; does not move MasterLayout slots.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local MapUtil = require(script.Parent.MapUtil)
local Architect = require(script.Parent.Architect)
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local ConceptPolish = {}

local function mushroom(parent, cf, stemH, capScale, color)
	MapUtil.Part({
		Name = "MushroomStem",
		Parent = parent,
		Size = Vector3.new(2.5 * capScale, stemH, 2.5 * capScale),
		CFrame = cf * CFrame.new(0, stemH / 2, 0),
		Color = Color3.fromRGB(240, 235, 220),
		Material = Enum.Material.SmoothPlastic,
		CanCollide = true,
	})
	local cap = MapUtil.Part({
		Name = "MushroomCap",
		Parent = parent,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(10, 5, 10) * capScale,
		CFrame = cf * CFrame.new(0, stemH + 1.5 * capScale, 0),
		Color = color,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.15,
	})
	MapUtil.Light(cap, color, 2.2, 28)
	cap:SetAttribute("NightLight", true)
	return cap
end

local function banner(parent, cf, color)
	MapUtil.Part({
		Name = "BannerPole",
		Parent = parent,
		Size = Vector3.new(0.5, 14, 0.5),
		CFrame = cf * CFrame.new(0, 7, 0),
		Color = Color3.fromRGB(60, 50, 40),
		CanCollide = false,
	})
	local cloth = MapUtil.Part({
		Name = "BannerCloth",
		Parent = parent,
		Size = Vector3.new(5, 7, 0.3),
		CFrame = cf * CFrame.new(2.5, 8, 0),
		Color = color,
		Material = Enum.Material.Fabric,
		CanCollide = false,
	})
	-- Egg icon blot
	MapUtil.Part({
		Name = "BannerEgg",
		Parent = parent,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.2, 2.8, 0.4),
		CFrame = cloth.CFrame * CFrame.new(0, 0.5, -0.2),
		Color = Color3.fromRGB(255, 255, 255),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
end

function ConceptPolish.Gardens(world: Folder)
	local folder = world:FindFirstChild("EmeraldGardens")
	if not folder then
		return
	end
	local cx, cz = MasterLayout.Districts.EmeraldGardens.X, MasterLayout.Districts.EmeraldGardens.Z

	-- Entrance arch (concept: wooden arch + green glow)
	Architect.SignArch(folder, CFrame.new(cx + 70, 0, cz + 70) * CFrame.Angles(0, math.rad(45), 0), "EMERALD GARDENS", Color3.fromRGB(80, 255, 160))

	-- Giant glowing mushrooms (hero props)
	local mushColors = {
		Color3.fromRGB(180, 120, 255),
		Color3.fromRGB(80, 220, 255),
		Color3.fromRGB(120, 255, 180),
		Color3.fromRGB(255, 140, 200),
		Color3.fromRGB(100, 200, 255),
	}
	for i = 1, 12 do
		local a = (i / 12) * math.pi * 2
		local r = 35 + (i % 4) * 15
		mushroom(folder, CFrame.new(cx + math.cos(a) * r, 1, cz + math.sin(a) * r), 8 + (i % 5) * 3, 0.7 + (i % 3) * 0.35, mushColors[((i - 1) % #mushColors) + 1])
	end

	-- Waterfall ledge
	MapUtil.Part({
		Name = "WaterfallCliff",
		Parent = folder,
		Size = Vector3.new(30, 28, 12),
		CFrame = CFrame.new(cx - 60, 14, cz - 50),
		Color = Color3.fromRGB(70, 75, 85),
		Material = Enum.Material.Rock,
		CanCollide = true,
	})
	local fall = MapUtil.Part({
		Name = "Waterfall",
		Parent = folder,
		Size = Vector3.new(12, 24, 2),
		CFrame = CFrame.new(cx - 55, 12, cz - 44),
		Color = Color3.fromRGB(120, 200, 255),
		Material = Enum.Material.Glass,
		Transparency = 0.45,
		CanCollide = false,
	})
	MapUtil.Light(fall, Color3.fromRGB(120, 220, 255), 1.5, 24)

	-- Wooden bridge over creek (concept)
	MapUtil.Part({
		Name = "Creek",
		Parent = folder,
		Size = Vector3.new(50, 1.5, 10),
		CFrame = CFrame.new(cx + 10, 0.5, cz + 20),
		Color = Color3.fromRGB(50, 100, 150),
		Material = Enum.Material.Glass,
		Transparency = 0.3,
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "WoodBridge",
		Parent = folder,
		Size = Vector3.new(14, 1.2, 18),
		CFrame = CFrame.new(cx + 10, 2.2, cz + 20),
		Color = Color3.fromRGB(120, 80, 45),
		Material = Enum.Material.WoodPlanks,
		CanCollide = true,
	})
	for _, side in { -1, 1 } do
		MapUtil.Part({
			Name = "BridgeRail",
			Parent = folder,
			Size = Vector3.new(0.5, 2.5, 18),
			CFrame = CFrame.new(cx + 10 + side * 6.5, 3.8, cz + 20),
			Color = Color3.fromRGB(90, 60, 35),
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
	end
	-- Dense pines
	for i = 1, 16 do
		local a = (i / 16) * math.pi * 2
		local r = 55 + (i % 4) * 12
		MapUtil.Tree(folder, CFrame.new(cx + math.cos(a) * r, 0, cz + math.sin(a) * r), 14 + (i % 5) * 2)
	end

	-- Firefly anchors
	for i = 1, 6 do
		local a = (i / 6) * math.pi * 2
		local anchor = MapUtil.Part({
			Name = "FireflyAnchor",
			Parent = folder,
			Size = Vector3.new(1, 1, 1),
			CFrame = CFrame.new(cx + math.cos(a) * 40, 10, cz + math.sin(a) * 40),
			Transparency = 1,
			CanCollide = false,
		})
		local att = Instance.new("Attachment")
		att.Parent = anchor
		local pe = Instance.new("ParticleEmitter")
		pe.Name = "Fireflies"
		pe.Rate = 8
		pe.Lifetime = NumberRange.new(2, 4)
		pe.Speed = NumberRange.new(0.3, 1)
		pe.Size = NumberSequence.new(0.2, 0)
		pe.Color = ColorSequence.new(Color3.fromRGB(180, 255, 140))
		pe.LightEmission = 1
		pe.Parent = att
	end
end

function ConceptPolish.Harbor(world: Folder)
	local folder = world:FindFirstChild("Harbor")
	if not folder then
		return
	end
	local cx, cz = MasterLayout.Districts.Harbor.X, MasterLayout.Districts.Harbor.Z

	-- Red/white lighthouse stripes (concept)
	local lh = folder:FindFirstChild("Lighthouse")
	if lh and lh:IsA("BasePart") then
		for i = 1, 5 do
			MapUtil.Part({
				Name = "LhStripe",
				Parent = folder,
				Size = Vector3.new(12.4, 4, 12.4),
				CFrame = lh.CFrame * CFrame.new(0, -20 + i * 8, 0),
				Color = if i % 2 == 0 then Color3.fromRGB(220, 50, 50) else Color3.fromRGB(245, 245, 250),
				Material = Enum.Material.SmoothPlastic,
				CanCollide = false,
			})
		end
	end

	-- Neon dock edges
	for i = 1, 3 do
		local dockZ = cz + 50
		local dockX = cx - 40 + i * 30
		MapUtil.Part({
			Name = "DockNeon",
			Parent = folder,
			Size = Vector3.new(12.5, 0.4, 0.6),
			CFrame = CFrame.new(dockX, 2, dockZ + 25),
			Color = Color3.fromRGB(80, 200, 255),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end

	-- Hero galleon
	local ship = Instance.new("Model")
	ship.Name = "Galleon"
	ship.Parent = folder
	MapUtil.Part({
		Name = "Hull",
		Parent = ship,
		Size = Vector3.new(18, 8, 42),
		CFrame = CFrame.new(cx + 10, 5, cz + 95),
		Color = Color3.fromRGB(120, 75, 45),
		Material = Enum.Material.Wood,
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "Deck",
		Parent = ship,
		Size = Vector3.new(16, 1, 38),
		CFrame = CFrame.new(cx + 10, 9.5, cz + 95),
		Color = Color3.fromRGB(150, 100, 60),
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "Mast",
		Parent = ship,
		Size = Vector3.new(1.5, 28, 1.5),
		CFrame = CFrame.new(cx + 10, 22, cz + 95),
		Color = Color3.fromRGB(90, 60, 40),
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "Sail",
		Parent = ship,
		Size = Vector3.new(14, 16, 0.4),
		CFrame = CFrame.new(cx + 10, 20, cz + 95),
		Color = Color3.fromRGB(245, 240, 220),
		Material = Enum.Material.Fabric,
		CanCollide = false,
	})
	-- Soft bob
	task.defer(function()
		local hull = ship:FindFirstChild("Hull")
		if not hull or not hull:IsA("BasePart") then
			return
		end
		local base = hull.CFrame
		while ship.Parent do
			TweenService:Create(hull, TweenInfo.new(2.5, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), {
				CFrame = base * CFrame.new(0, 0.8, 0) * CFrame.Angles(0, 0, math.rad(2)),
			}):Play()
			task.wait(8)
		end
	end)

	Architect.SignArch(folder, CFrame.new(cx - 70, 0, cz - 20), "HARBOR", GameInfo.Theme.Cyan)

	-- Crates
	for i = 1, 8 do
		MapUtil.Part({
			Name = "Crate",
			Parent = folder,
			Size = Vector3.new(3, 3, 3),
			CFrame = CFrame.new(cx - 20 + i * 5, 2.5, cz + 30 + (i % 3) * 4),
			Color = Color3.fromRGB(130, 90, 50),
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
	end
end

function ConceptPolish.Caverns(world: Folder)
	local folder = world:FindFirstChild("CrystalCaverns")
	if not folder then
		return
	end
	local cx, cz = MasterLayout.Districts.CrystalCaverns.X, MasterLayout.Districts.CrystalCaverns.Z

	-- Giant exterior crystals (concept hero)
	local colors = {
		Color3.fromRGB(200, 100, 255),
		Color3.fromRGB(100, 180, 255),
		Color3.fromRGB(255, 120, 200),
		Color3.fromRGB(160, 80, 255),
	}
	for i = 1, 14 do
		local a = (i / 14) * math.pi * 2
		local r = 28 + (i % 5) * 6
		local h = 12 + (i % 6) * 5
		local crystal = MapUtil.Part({
			Name = "GiantCrystal",
			Parent = folder,
			Size = Vector3.new(4, h, 4),
			CFrame = CFrame.new(cx + math.cos(a) * r, h / 2, cz + math.sin(a) * r)
				* CFrame.Angles(math.rad(10 + i * 3), a, math.rad(8)),
			Color = colors[((i - 1) % #colors) + 1],
			Material = Enum.Material.Neon,
			CanCollide = true,
			Transparency = 0.2,
		})
		MapUtil.Light(crystal, crystal.Color, 1.8, 22)
		crystal:SetAttribute("NightLight", true)
		task.defer(function()
			while crystal.Parent do
				TweenService:Create(crystal, TweenInfo.new(2, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), {
					Transparency = 0.45,
				}):Play()
				task.wait(6)
			end
		end)
	end

	-- Minecart track into cave
	for i = 0, 12 do
		MapUtil.Part({
			Name = "Track",
			Parent = folder,
			Size = Vector3.new(3, 0.4, 4),
			CFrame = CFrame.new(cx, 1.2, cz + 20 - i * 4),
			Color = Color3.fromRGB(50, 50, 60),
			Material = Enum.Material.Metal,
			CanCollide = true,
		})
		if i % 2 == 0 then
			MapUtil.Part({
				Name = "Tie",
				Parent = folder,
				Size = Vector3.new(5, 0.3, 1),
				CFrame = CFrame.new(cx, 1.0, cz + 20 - i * 4),
				Color = Color3.fromRGB(90, 60, 40),
				Material = Enum.Material.Wood,
				CanCollide = true,
			})
		end
	end
	MapUtil.Part({
		Name = "Minecart",
		Parent = folder,
		Size = Vector3.new(4, 3, 5),
		CFrame = CFrame.new(cx, 3, cz + 10),
		Color = Color3.fromRGB(100, 70, 50),
		Material = Enum.Material.Metal,
		CanCollide = false,
	})
end

function ConceptPolish.Arena(world: Folder)
	local folder = world:FindFirstChild("EventArena")
	if not folder then
		return
	end
	local cx, cz = MasterLayout.Districts.EventArena.X, MasterLayout.Districts.EventArena.Z

	-- Massive neon gate sign
	local sign = MapUtil.Part({
		Name = "ArenaNeonSign",
		Parent = folder,
		Size = Vector3.new(40, 10, 2),
		CFrame = CFrame.new(cx, 22, cz + 72),
		Color = Color3.fromRGB(255, 80, 120),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Label(sign, "EVENT ARENA", Color3.fromRGB(255, 220, 120), 1, 52)
	MapUtil.Light(sign, Color3.fromRGB(255, 100, 140), 3, 50)

	-- Floodlights
	for i = 1, 6 do
		local a = (i / 6) * math.pi * 2
		local pole = MapUtil.Part({
			Name = "FloodPole",
			Parent = folder,
			Size = Vector3.new(1.5, 22, 1.5),
			CFrame = CFrame.new(cx + math.cos(a) * 65, 12, cz + math.sin(a) * 65),
			Color = Color3.fromRGB(50, 50, 60),
			CanCollide = true,
		})
		local lamp = MapUtil.Part({
			Name = "FloodLamp",
			Parent = folder,
			Size = Vector3.new(4, 2, 4),
			CFrame = pole.CFrame * CFrame.new(0, 12, 0),
			Color = Color3.fromRGB(200, 140, 255),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		MapUtil.Light(lamp, Color3.fromRGB(200, 140, 255), 3, 45)
		lamp:SetAttribute("NightLight", true)
	end

	-- Egg emblem above gate
	Architect.EggMesh(folder, CFrame.new(cx, 30, cz + 72), 1.8, GameInfo.Theme.Gold, Color3.fromRGB(255, 240, 180))
end

function ConceptPolish.SkyNest(world: Folder)
	local folder = world:FindFirstChild("SkyNest")
	if not folder then
		return
	end
	local cx, cy, cz = 0, 200, -500

	-- Mini palace silhouette on island
	MapUtil.Part({
		Name = "PalaceBody",
		Parent = folder,
		Size = Vector3.new(40, 22, 32),
		CFrame = CFrame.new(cx, cy + 22, cz - 10),
		Color = Color3.fromRGB(240, 235, 250),
		Material = Enum.Material.Marble,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "PalaceDome",
		Parent = folder,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(28, 18, 28),
		CFrame = CFrame.new(cx, cy + 38, cz - 10),
		Color = Color3.fromRGB(200, 140, 255),
		Material = Enum.Material.Neon,
		Transparency = 0.25,
		CanCollide = false,
	})
	MapUtil.Light(folder:FindFirstChild("PalaceDome") :: BasePart, Color3.fromRGB(180, 120, 255), 3, 60)
	for _, side in { -1, 1 } do
		MapUtil.Part({
			Name = "PalaceTower",
			Parent = folder,
			Size = Vector3.new(10, 30, 10),
			CFrame = CFrame.new(cx + side * 22, cy + 26, cz - 10),
			Color = Color3.fromRGB(230, 225, 245),
			CanCollide = true,
		})
	end
	-- Under-glow beam
	MapUtil.Part({
		Name = "SkyBeam",
		Parent = folder,
		Size = Vector3.new(20, 160, 20),
		CFrame = CFrame.new(cx, cy - 70, cz),
		Color = Color3.fromRGB(160, 100, 255),
		Material = Enum.Material.ForceField,
		Transparency = 0.7,
		CanCollide = false,
	})
	-- Clouds
	for i = 1, 8 do
		local a = (i / 8) * math.pi * 2
		MapUtil.Part({
			Name = "Cloud",
			Parent = folder,
			Size = Vector3.new(30, 8, 20),
			CFrame = CFrame.new(cx + math.cos(a) * 55, cy - 5 + (i % 3) * 4, cz + math.sin(a) * 40),
			Color = Color3.fromRGB(255, 255, 255),
			Material = Enum.Material.SmoothPlastic,
			Transparency = 0.35,
			CanCollide = false,
		})
	end
	Architect.EggMesh(folder, CFrame.new(cx, cy + 14, cz + 8), 3.2, GameInfo.Theme.Gold, Color3.fromRGB(255, 240, 200))
end

function ConceptPolish.BlackMarket(world: Folder)
	local folder = world:FindFirstChild("BlackMarket")
	if not folder then
		return
	end
	local cx, cz = MasterLayout.BlackMarket.X, MasterLayout.BlackMarket.Z
	Architect.SignArch(folder, CFrame.new(cx - 40, 0, cz) * CFrame.Angles(0, math.rad(90), 0), "BLACK MARKET", Color3.fromRGB(180, 80, 255))
	for i = 1, 6 do
		local lamp = MapUtil.Part({
			Name = "PurpleLantern",
			Parent = folder,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(2.5, 2.5, 2.5),
			CFrame = CFrame.new(cx - 20 + i * 8, 10, cz + ((i % 2) * 8 - 4)),
			Color = Color3.fromRGB(160, 60, 255),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		MapUtil.Light(lamp, Color3.fromRGB(160, 60, 255), 2.5, 28)
		lamp:SetAttribute("NightLight", true)
	end
	for i = 1, 5 do
		MapUtil.Part({
			Name = "Barrel",
			Parent = folder,
			Size = Vector3.new(3, 4, 3),
			CFrame = CFrame.new(cx - 10 + i * 6, 3, cz + 12),
			Color = Color3.fromRGB(90, 55, 35),
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
	end
end

function ConceptPolish.Buildings(world: Folder)
	local buildings = world:FindFirstChild("Buildings")
	if not buildings then
		return
	end

	-- Museum colonnade
	local museum = buildings:FindFirstChild("CollectionMuseum")
	if museum then
		local mus = MasterLayout.Buildings.Museum
		local base = CFrame.lookAt(Vector3.new(mus.X, 1, mus.Z), Vector3.new(0, 1, 0))
		for i = -3, 3 do
			MapUtil.Part({
				Name = "MuseumColumn",
				Parent = museum,
				Size = Vector3.new(3, 16, 3),
				CFrame = base * CFrame.new(i * 7, 10, mus.Size.Z / 2 + 4),
				Color = Color3.fromRGB(245, 240, 225),
				Material = Enum.Material.Marble,
				CanCollide = true,
			})
		end
		banner(museum, base * CFrame.new(-20, 0, mus.Size.Z / 2 + 8), Color3.fromRGB(180, 50, 70))
		banner(museum, base * CFrame.new(20, 0, mus.Size.Z / 2 + 8), Color3.fromRGB(180, 50, 70))
	end

	-- Emporium rooftop egg sign + banners
	local emp = buildings:FindFirstChild("EggEmporium")
	if emp then
		local e = MasterLayout.Buildings.Emporium
		local base = CFrame.lookAt(Vector3.new(e.X, 1, e.Z), Vector3.new(0, 1, 0))
		Architect.EggMesh(emp, base * CFrame.new(0, 26, e.Size.Z / 2 + 2), 2.5, Color3.fromRGB(255, 245, 255), Color3.fromRGB(180, 100, 255))
		banner(emp, base * CFrame.new(-22, 0, e.Size.Z / 2 + 6), Color3.fromRGB(120, 60, 180))
		banner(emp, base * CFrame.new(22, 0, e.Size.Z / 2 + 6), Color3.fromRGB(120, 60, 180))
	end

	-- Night market striped stall awnings (concept: purple/pink + red-white)
	local nm = buildings:FindFirstChild("NightMarket")
	if nm then
		local n = MasterLayout.Buildings.NightMarket
		local base = CFrame.lookAt(Vector3.new(n.X, 1, n.Z), Vector3.new(0, 1, 0))
		for i = 1, 5 do
			MapUtil.Part({
				Name = "StringLight",
				Parent = nm,
				Size = Vector3.new(0.4, 0.4, 0.4),
				CFrame = base * CFrame.new(-16 + i * 8, 14, n.Size.Z / 2 + 6),
				Color = Color3.fromRGB(255, 220, 120),
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
		end
		for i = 1, 8 do
			local lantern = MapUtil.Part({
				Name = "MarketLantern",
				Parent = nm,
				Shape = Enum.PartType.Ball,
				Size = Vector3.new(1.8, 1.8, 1.8),
				CFrame = base * CFrame.new(-20 + i * 5, 12, 0),
				Color = Color3.fromRGB(255, 160, 80),
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
			MapUtil.Light(lantern, Color3.fromRGB(255, 180, 100), 1.2, 16)
		end
		-- Striped stall canopies in front row
		for i = -2, 2 do
			local stallX = i * 12
			MapUtil.Part({
				Name = "StallCounter",
				Parent = nm,
				Size = Vector3.new(8, 3, 5),
				CFrame = base * CFrame.new(stallX, 2.5, n.Size.Z / 2 + 10),
				Color = Color3.fromRGB(90, 60, 40),
				Material = Enum.Material.Wood,
				CanCollide = true,
			})
			for stripe = 0, 3 do
				MapUtil.Part({
					Name = "AwningStripe",
					Parent = nm,
					Size = Vector3.new(2, 0.4, 6),
					CFrame = base * CFrame.new(stallX - 3 + stripe * 2, 5.5, n.Size.Z / 2 + 10),
					Color = if stripe % 2 == 0 then Color3.fromRGB(220, 50, 70) else Color3.fromRGB(250, 245, 240),
					Material = Enum.Material.Fabric,
					CanCollide = false,
				})
			end
		end
	end

	-- Lab roof beakers already exist; add green neon sign glow
	local lab = buildings:FindFirstChild("MutationLab")
	if lab then
		local L = MasterLayout.Buildings.MutationLab
		local base = CFrame.lookAt(Vector3.new(L.X, 1, L.Z), Vector3.new(0, 1, 0))
		local beaker = MapUtil.Part({
			Name = "LabBeakerIcon",
			Parent = lab,
			Size = Vector3.new(6, 10, 6),
			CFrame = base * CFrame.new(0, 24, 0),
			Color = Color3.fromRGB(100, 255, 140),
			Material = Enum.Material.Glass,
			Transparency = 0.3,
			CanCollide = false,
		})
		MapUtil.Light(beaker, Color3.fromRGB(100, 255, 140), 2, 30)
	end
end

function ConceptPolish.Nests(world: Folder)
	local plots = world:FindFirstChild("Plots")
	if not plots then
		return
	end
	for _, nestDef in MasterLayout.Nests do
		local plot = plots:FindFirstChild("Plot" .. nestDef.Id)
		if plot then
			-- Raised stone pedestal ring (concept: circular nest pads)
			local accent = nestDef.Accent
			MapUtil.Part({
				Name = "NestPedestal",
				Parent = plot,
				Size = Vector3.new(18, 3, 18),
				CFrame = CFrame.new(nestDef.X, 2.5, nestDef.Z),
				Color = Color3.fromRGB(70, 65, 85),
				Material = Enum.Material.Cobblestone,
				CanCollide = true,
			})
			MapUtil.Part({
				Name = "NestRimGlow",
				Parent = plot,
				Size = Vector3.new(20, 0.6, 20),
				CFrame = CFrame.new(nestDef.X, 4.2, nestDef.Z),
				Color = accent,
				Material = Enum.Material.Neon,
				Transparency = 0.35,
				CanCollide = false,
			})
			local plate = MapUtil.Part({
				Name = "NestNameplate",
				Parent = plot,
				Size = Vector3.new(12, 4, 0.6),
				CFrame = CFrame.new(nestDef.X, 8, nestDef.Z - 16),
				Color = Color3.fromRGB(30, 32, 50),
				CanCollide = false,
			})
			MapUtil.Label(plate, "NEST " .. nestDef.Id, accent, 0.5, 36)
			MapUtil.Light(plate, accent, 1.5, 24)
			Architect.Lantern(plot, CFrame.new(nestDef.X + 14, 0, nestDef.Z + 14), accent)
			Architect.Lantern(plot, CFrame.new(nestDef.X - 14, 0, nestDef.Z - 14), accent)
			-- Showcase egg on pedestal
			Architect.EggMesh(plot, CFrame.new(nestDef.X, 6.5, nestDef.Z), 1.6, accent:Lerp(Color3.new(1, 1, 1), 0.3), accent)
		end
	end
end

function ConceptPolish.PlazaBanners(world: Folder)
	local plaza = world:FindFirstChild("CentralPlaza")
	if not plaza then
		return
	end
	for i = 0, 7 do
		local a = (i / 8) * math.pi * 2
		banner(plaza, CFrame.new(math.cos(a) * 85, 0, math.sin(a) * 85) * CFrame.Angles(0, -a, 0), Color3.fromRGB(120, 60, 180))
	end
end

function ConceptPolish.Apply(world: Folder)
	print("[EggsAfterDark] ConceptPolish pass…")
	pcall(ConceptPolish.Gardens, world)
	pcall(ConceptPolish.Harbor, world)
	pcall(ConceptPolish.Caverns, world)
	pcall(ConceptPolish.Arena, world)
	pcall(ConceptPolish.SkyNest, world)
	pcall(ConceptPolish.BlackMarket, world)
	pcall(ConceptPolish.Buildings, world)
	pcall(ConceptPolish.Nests, world)
	pcall(ConceptPolish.PlazaBanners, world)
	print("[EggsAfterDark] ConceptPolish done")
end

return ConceptPolish
