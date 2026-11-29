-- Living-city details: Neon District, shutters, moon, birds, guards, ship, countdown.

local TweenService = game:GetService("TweenService")
local MapUtil = require(script.Parent.MapUtil)

local MapLife = {}

local MAGENTA = Color3.fromRGB(255, 60, 180)
local CYAN = Color3.fromRGB(80, 220, 255)
local GOLD = Color3.fromRGB(255, 200, 70)

local nightFlag = false
local function isNightNow(): boolean
	return nightFlag
end
function MapLife.SetNightFlag(v: boolean)
	nightFlag = v
end

function MapLife.Build(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "CityLife"
	folder.Parent = world

	----------------------------------------------------------------
	-- Neon District (east alleys near Mutation Lab / Black Market)
	----------------------------------------------------------------
	local neon = Instance.new("Folder")
	neon.Name = "NeonDistrict"
	neon.Parent = folder

	for i = 1, 6 do
		local alley = MapUtil.Part({
			Name = "Alley",
			Parent = neon,
			Size = Vector3.new(10, 0.5, 40),
			CFrame = CFrame.new(95 + (i % 3) * 8, 1.1, -30 + i * 12),
			Color = Color3.fromRGB(25, 20, 35),
			Material = Enum.Material.Asphalt,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "AlleyNeon",
			Parent = neon,
			Size = Vector3.new(0.6, 0.2, 38),
			CFrame = alley.CFrame * CFrame.new(0, 0.4, 0),
			Color = if i % 2 == 0 then MAGENTA else CYAN,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.2,
		})
		MapUtil.Part({
			Name = "AlleySign",
			Parent = neon,
			Size = Vector3.new(8, 2.5, 0.4),
			CFrame = CFrame.new(100 + (i % 3) * 6, 8, -20 + i * 12),
			Color = MAGENTA,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end
	MapUtil.SignPost(neon, CFrame.new(90, 1, 40) * CFrame.Angles(0, math.rad(-90), 0), "NEON DISTRICT — DANGER AT NIGHT", MAGENTA)

	-- Night shortcuts / overhang neon arches in alleys
	for i = 1, 4 do
		MapUtil.Part({
			Name = "AlleyArch",
			Parent = neon,
			Size = Vector3.new(12, 1, 1.5),
			CFrame = CFrame.new(110, 9, -10 + i * 18),
			Color = if i % 2 == 0 then MAGENTA else CYAN,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.25,
		})
		MapUtil.Part({
			Name = "AlleyWall",
			Parent = neon,
			Size = Vector3.new(1.5, 14, 18),
			CFrame = CFrame.new(118, 8, -10 + i * 18),
			Color = Color3.fromRGB(30, 20, 40),
			CanCollide = true,
		})
	end

	-- Suspicious alley entrance to underground Black Market (east)
	local alleyDoor = MapUtil.Part({
		Name = "BlackMarketAlleyDoor",
		Parent = neon,
		Size = Vector3.new(8, 12, 1.5),
		CFrame = CFrame.new(130, 7, 25),
		Color = Color3.fromRGB(40, 10, 40),
		Material = Enum.Material.Metal,
		CanCollide = true,
	})
	alleyDoor:SetAttribute("NightOnly", true)
	alleyDoor:SetAttribute("BlackMarketGate", true)
	local glow = MapUtil.Part({
		Name = "AlleyGlowSign",
		Parent = neon,
		Size = Vector3.new(10, 3, 0.5),
		CFrame = CFrame.new(130, 14, 25),
		Color = MAGENTA,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	glow:SetAttribute("NightLight", true)
	MapUtil.Label(glow, "▼ BLACK MARKET ▼ NIGHT ONLY", MAGENTA, 2, 40)
	MapUtil.Light(glow, MAGENTA, 2, 24)

	----------------------------------------------------------------
	-- Shop shutters (close at night on Emporium)
	----------------------------------------------------------------
	local shutter = MapUtil.Part({
		Name = "EmporiumShutter",
		Parent = folder,
		Size = Vector3.new(14, 0.8, 1.2),
		CFrame = CFrame.new(0, 14, -88),
		Color = Color3.fromRGB(50, 55, 70),
		Material = Enum.Material.Metal,
		CanCollide = false,
		Transparency = 1,
	})
	shutter:SetAttribute("DayY", 14)
	shutter:SetAttribute("NightY", 7)

	----------------------------------------------------------------
	-- Giant moon (night)
	----------------------------------------------------------------
	local moon = MapUtil.Part({
		Name = "GiantMoon",
		Parent = folder,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(80, 80, 80),
		CFrame = CFrame.new(200, 220, -400),
		Color = Color3.fromRGB(255, 240, 210),
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 1,
		CastShadow = false,
	})
	moon:SetAttribute("NightOnlyVisible", true)

	----------------------------------------------------------------
	-- Day birds (simple orbiting parts)
	----------------------------------------------------------------
	local birds = Instance.new("Folder")
	birds.Name = "Birds"
	birds.Parent = folder
	for i = 1, 6 do
		local bird = MapUtil.Part({
			Name = "Bird",
			Parent = birds,
			Size = Vector3.new(1.2, 0.4, 2),
			CFrame = CFrame.new(math.cos(i) * 40, 28 + i, math.sin(i) * 40),
			Color = Color3.fromRGB(40, 40, 50),
			CanCollide = false,
		})
		bird:SetAttribute("BirdIndex", i)
	end
	task.spawn(function()
		local t = 0
		while birds.Parent do
			t += 0.03
			for _, bird in birds:GetChildren() do
				if bird:IsA("BasePart") then
					local i = bird:GetAttribute("BirdIndex") or 1
					local a = t * 0.4 + i
					bird.CFrame = CFrame.new(math.cos(a) * (50 + i * 8), 26 + math.sin(t + i) * 3, math.sin(a) * (50 + i * 8))
						* CFrame.Angles(0, -a + math.pi / 2, 0)
					bird.Transparency = if isNightNow() then 1 else 0
				end
			end
			task.wait(0.05)
		end
	end)

	----------------------------------------------------------------
	-- Night guards (patrol ring)
	----------------------------------------------------------------
	local guards = Instance.new("Folder")
	guards.Name = "NightGuards"
	guards.Parent = folder
	for i = 1, 4 do
		local g = Instance.new("Model")
		g.Name = "Guard" .. i
		g.Parent = guards
		local torso = MapUtil.Part({
			Name = "Torso",
			Parent = g,
			Size = Vector3.new(2, 2.4, 1.2),
			CFrame = CFrame.new(math.cos(i) * 100, 3, math.sin(i) * 100),
			Color = Color3.fromRGB(40, 50, 90),
			CanCollide = false,
		})
		MapUtil.Part({
			Name = "Head",
			Parent = g,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(1.4, 1.4, 1.4),
			CFrame = torso.CFrame * CFrame.new(0, 1.8, 0),
			Color = Color3.fromRGB(255, 220, 180),
			CanCollide = false,
		})
		MapUtil.Label(torso, "GUARD", Color3.fromRGB(255, 100, 100), 3, 24)
		g:SetAttribute("PatrolIndex", i)
		g:SetAttribute("NightOnlyVisible", true)
		for _, p in g:GetDescendants() do
			if p:IsA("BasePart") then
				p.Transparency = 1
			end
		end
	end
	task.spawn(function()
		local t = 0
		while guards.Parent do
			t += 0.04
			local night = isNightNow()
			for _, g in guards:GetChildren() do
				local i = g:GetAttribute("PatrolIndex") or 1
				local a = t * 0.25 + (i / 4) * math.pi * 2
				local pos = Vector3.new(math.cos(a) * 110, 3, math.sin(a) * 110)
				local torso = g:FindFirstChild("Torso")
				if torso and torso:IsA("BasePart") then
					torso.CFrame = CFrame.new(pos) * CFrame.Angles(0, -a + math.pi / 2, 0)
					local head = g:FindFirstChild("Head")
					if head and head:IsA("BasePart") then
						head.CFrame = torso.CFrame * CFrame.new(0, 1.8, 0)
					end
				end
				for _, p in g:GetDescendants() do
					if p:IsA("BasePart") then
						p.Transparency = if night then 0 else 1
					end
				end
			end
			task.wait(0.05)
		end
	end)

	----------------------------------------------------------------
	-- Harbor mysterious ship (arrives at night)
	----------------------------------------------------------------
	local ship = MapUtil.Part({
		Name = "NightShip",
		Parent = folder,
		Size = Vector3.new(28, 10, 60),
		CFrame = CFrame.new(360, -20, 280), -- hidden under water by day
		Color = Color3.fromRGB(40, 30, 50),
		Material = Enum.Material.Wood,
		CanCollide = false,
	})
	ship:SetAttribute("DayY", -20)
	ship:SetAttribute("NightY", 4)
	MapUtil.Label(ship, "MYSTERIOUS SHIP", MAGENTA, 8, 36)
	MapUtil.Part({
		Name = "ShipSail",
		Parent = folder,
		Size = Vector3.new(1, 24, 18),
		CFrame = CFrame.new(360, -5, 280),
		Color = Color3.fromRGB(80, 20, 60),
		CanCollide = false,
		Transparency = 1,
	})

	-- Cosmetic boat bob
	task.spawn(function()
		local harbor = world:FindFirstChild("Harbor")
		if not harbor then
			return
		end
		local t = 0
		while harbor.Parent do
			t += 0.05
			for _, boat in harbor:GetChildren() do
				if boat.Name == "Boat" and boat:IsA("BasePart") then
					local base = boat:GetAttribute("BaseY")
					if typeof(base) ~= "number" then
						boat:SetAttribute("BaseY", boat.Position.Y)
						base = boat.Position.Y
					end
					boat.CFrame = CFrame.new(boat.Position.X, base + math.sin(t + boat.Position.X) * 0.4, boat.Position.Z)
						* CFrame.Angles(0, boat.Orientation.Y * math.pi / 180, math.sin(t) * 0.05)
				end
			end
			task.wait(0.08)
		end
	end)

	----------------------------------------------------------------
	-- Falling leaves in forest
	----------------------------------------------------------------
	local gardens = world:FindFirstChild("EmeraldGardens")
	if gardens then
		local leafAnchor = MapUtil.Part({
			Name = "LeafAnchor",
			Parent = gardens,
			Size = Vector3.new(1, 1, 1),
			CFrame = CFrame.new(-300, 18, -220),
			Transparency = 1,
			CanCollide = false,
		})
		local att = Instance.new("Attachment")
		att.Parent = leafAnchor
		local leaves = Instance.new("ParticleEmitter")
		leaves.Name = "FallingLeaves"
		leaves.Rate = 6
		leaves.Lifetime = NumberRange.new(3, 5)
		leaves.Speed = NumberRange.new(1, 3)
		leaves.SpreadAngle = Vector2.new(40, 40)
		leaves.Size = NumberSequence.new(0.4, 0.1)
		leaves.Color = ColorSequence.new(Color3.fromRGB(80, 160, 60), Color3.fromRGB(180, 140, 40))
		leaves.Parent = att
	end

	----------------------------------------------------------------
	-- Siren anchor (played via attribute toggle / announcement)
	----------------------------------------------------------------
	local siren = MapUtil.Part({
		Name = "SirenBeacon",
		Parent = folder,
		Size = Vector3.new(4, 4, 4),
		CFrame = CFrame.new(0, 40, 0),
		Color = Color3.fromRGB(255, 60, 60),
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 1,
	})
	siren:SetAttribute("Siren", true)

	----------------------------------------------------------------
	-- Wind socks / flags along the ring
	----------------------------------------------------------------
	local roads = world:FindFirstChild("Roads")
	if roads then
		for i = 1, 8 do
			local a = (i / 8) * math.pi * 2
			local pole = MapUtil.Part({
				Name = "WindPole",
				Parent = folder,
				Size = Vector3.new(0.4, 10, 0.4),
				CFrame = CFrame.new(math.cos(a) * 190, 6, math.sin(a) * 190),
				Color = Color3.fromRGB(50, 50, 60),
				CanCollide = false,
			})
			local sock = MapUtil.Part({
				Name = "Flag",
				Parent = folder,
				Size = Vector3.new(4, 1.5, 0.2),
				CFrame = CFrame.new(math.cos(a) * 192, 10, math.sin(a) * 192),
				Color = if i % 2 == 0 then CYAN else MAGENTA,
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
		end
	end

	-- More direction signs
	local signs = world:FindFirstChild("DirectionSigns") or folder
	MapUtil.SignPost(signs, CFrame.new(-220, 1, -180), "FOREST →", Color3.fromRGB(80, 220, 120))
	MapUtil.SignPost(signs, CFrame.new(220, 1, 180), "HARBOR →", CYAN)
	MapUtil.SignPost(signs, CFrame.new(220, 1, -180), "CRYSTAL CAVERNS →", Color3.fromRGB(160, 100, 255))
	MapUtil.SignPost(signs, CFrame.new(-180, 1, 220), "EVENT ARENA →", Color3.fromRGB(255, 140, 50))
	MapUtil.SignPost(signs, CFrame.new(0, 1, -310), "SKY NEST ↑", GOLD)

	return folder
end

function MapLife.ApplyNight(world: Folder, isNight: boolean)
	MapLife.SetNightFlag(isNight)
	local life = world:FindFirstChild("CityLife")
	if not life then
		return
	end

	local moon = life:FindFirstChild("GiantMoon")
	if moon and moon:IsA("BasePart") then
		moon.Transparency = if isNight then 0.15 else 1
	end

	local shutter = life:FindFirstChild("EmporiumShutter")
	if shutter and shutter:IsA("BasePart") then
		local y = if isNight then (shutter:GetAttribute("NightY") or 7) else (shutter:GetAttribute("DayY") or 14)
		TweenService:Create(shutter, TweenInfo.new(1.2), {
			Position = Vector3.new(shutter.Position.X, y, shutter.Position.Z),
			Transparency = if isNight then 0.1 else 1,
			CanCollide = isNight,
		}):Play()
	end

	local ship = life:FindFirstChild("NightShip")
	if ship and ship:IsA("BasePart") then
		local y = if isNight then (ship:GetAttribute("NightY") or 4) else (ship:GetAttribute("DayY") or -20)
		TweenService:Create(ship, TweenInfo.new(2), {
			Position = Vector3.new(ship.Position.X, y, ship.Position.Z),
		}):Play()
		local sail = life:FindFirstChild("ShipSail")
		if sail and sail:IsA("BasePart") then
			sail.Transparency = if isNight then 0.2 else 1
			sail.Position = Vector3.new(sail.Position.X, y + 15, sail.Position.Z)
		end
	end

	-- Neon district signs brighter at night
	local neon = life:FindFirstChild("NeonDistrict")
	if neon then
		for _, p in neon:GetDescendants() do
			if p:IsA("BasePart") and p.Material == Enum.Material.Neon then
				p.Transparency = if isNight then 0 else 0.45
			end
		end
		local door = neon:FindFirstChild("BlackMarketAlleyDoor")
		if door and door:IsA("BasePart") then
			door.CanCollide = not isNight -- open passage at night
			door.Transparency = if isNight then 0.7 else 0
			local prompt = door:FindFirstChildOfClass("ProximityPrompt")
			if prompt then
				prompt.Enabled = isNight
			end
		end
	end

	-- Forest darker + glowing leaves
	local gardens = world:FindFirstChild("EmeraldGardens")
	if gardens then
		for _, p in gardens:GetDescendants() do
			if p:IsA("PointLight") then
				p.Brightness = if isNight then 0.3 else 1.2
			end
			if p:IsA("BasePart") and p.Name == "Canopy" then
				if isNight then
					p.Material = Enum.Material.Neon
					p.Color = Color3.fromRGB(40, 100, 70)
					p.Transparency = 0.25
				else
					p.Material = Enum.Material.Grass
					p.Color = Color3.fromRGB(50, 150, 80)
					p.Transparency = 0
				end
			end
			if p:IsA("BasePart") and p.Name == "HideBush" then
				p.Transparency = if isNight then 0.35 else 0.15
			end
		end
	end

	-- Plot defensive lights
	local plots = world:FindFirstChild("Plots")
	if plots then
		for _, plot in plots:GetChildren() do
			for _, d in plot:GetDescendants() do
				if d:IsA("BasePart") and (d.Name == "Lamp" or d:GetAttribute("NightLight")) then
					local light = d:FindFirstChildOfClass("PointLight")
					if light then
						light.Brightness = if isNight then 2.2 else 1
						light.Enabled = true
					end
				end
			end
		end
	end

	-- Sewer entrance unlock visual
	local sewers = world:FindFirstChild("Sewers")
	if sewers then
		for _, d in sewers:GetDescendants() do
			if d:IsA("ProximityPrompt") and string.find(d.Name, "Sewer") then
				d.Enabled = true -- always usable, but glow harder at night
			end
			if d:IsA("BasePart") and string.find(d.Name, "SewerEntrance") then
				d.Color = if isNight then Color3.fromRGB(120, 60, 160) else Color3.fromRGB(40, 40, 45)
			end
		end
	end

	-- Plaza countdown board text
	local countdown = world:FindFirstChild("EventCountdown", true)
	if countdown and countdown:IsA("BasePart") then
		local bb = countdown:FindFirstChild("Label")
		local label = bb and bb:FindFirstChildOfClass("TextLabel")
		if label then
			label.Text = if isNight then "NIGHT ACTIVE — HEIST WINDOW" else "NEXT NIGHT → WATCH THE SKY"
			label.TextColor3 = if isNight then MAGENTA else Color3.fromRGB(255, 120, 200)
		end
	end

	-- Siren flash
	if isNight then
		local siren = life:FindFirstChild("SirenBeacon")
		if siren and siren:IsA("BasePart") then
			siren.Transparency = 0.3
			task.delay(2.5, function()
				if siren.Parent then
					siren.Transparency = 1
				end
			end)
		end
	end

	-- Ground fog rolls in at night
	local fog = life:FindFirstChild("GroundFog")
	if not fog then
		fog = Instance.new("Part")
		fog.Name = "GroundFog"
		fog.Anchored = true
		fog.CanCollide = false
		fog.Size = Vector3.new(1, 1, 1)
		fog.Transparency = 1
		fog.CFrame = CFrame.new(0, 2, 0)
		fog.Parent = life
		local att = Instance.new("Attachment")
		att.Parent = fog
		local pe = Instance.new("ParticleEmitter")
		pe.Name = "FogParticles"
		pe.Rate = 0
		pe.Lifetime = NumberRange.new(4, 7)
		pe.Speed = NumberRange.new(0.5, 1.5)
		pe.SpreadAngle = Vector2.new(180, 180)
		pe.Size = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 8),
			NumberSequenceKeypoint.new(1, 18),
		})
		pe.Transparency = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.7),
			NumberSequenceKeypoint.new(1, 1),
		})
		pe.Color = ColorSequence.new(Color3.fromRGB(80, 50, 120))
		pe.LightEmission = 0.15
		pe.Parent = att
	end
	local pe = fog:FindFirstChild("FogParticles", true)
	if pe and pe:IsA("ParticleEmitter") then
		pe.Enabled = isNight
		pe.Rate = if isNight then 12 else 0
	end
end

function MapLife.ApplyEventBeam(world: Folder, color: Color3?)
	local plaza = world:FindFirstChild("CentralPlaza")
	if not plaza then
		return
	end
	local existing = plaza:FindFirstChild("EventBeam")
	if existing then
		existing:Destroy()
	end
	if not color then
		return
	end
	local beam = MapUtil.Part({
		Name = "EventBeam",
		Parent = plaza,
		Size = Vector3.new(4, 120, 4),
		CFrame = CFrame.new(0, 70, 0),
		Color = color,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.35,
	})
	MapUtil.Light(beam, color, 3, 50)
	-- Crack marks on floating egg
	local egg = plaza:FindFirstChild("FloatingEgg")
	local body = egg and egg:FindFirstChild("EggBody")
	if body and body:IsA("BasePart") then
		for i = 1, 4 do
			MapUtil.Part({
				Name = "Crack",
				Parent = plaza,
				Size = Vector3.new(0.3, 4, 0.3),
				CFrame = body.CFrame * CFrame.new((i - 2.5) * 1.5, 0, 4) * CFrame.Angles(0, 0, math.rad(20 * i)),
				Color = color,
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
		end
	end
end

return MapLife
