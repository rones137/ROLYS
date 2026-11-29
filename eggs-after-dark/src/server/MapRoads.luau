--[[
	Road network: plaza ring, cardinal spines, nest spokes, district highways.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local MapUtil = require(script.Parent.MapUtil)
local Architect = require(script.Parent.Architect)
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local MapRoads = {}

function MapRoads.Build(world: Folder)
	local roads = Instance.new("Folder")
	roads.Name = "Roads"
	roads.Parent = world

	local mainW = MasterLayout.Paths.MainWidth
	local nestW = MasterLayout.Paths.NestSpokeWidth
	local distW = MasterLayout.Paths.DistrictWidth
	local ringR = MasterLayout.Plaza.RingRoadRadius

	Architect.RingRoad(roads, ringR, MasterLayout.Plaza.RingRoadWidth, 32)

	-- Cardinal spines plaza → buildings
	Architect.Path(roads, "RoadNorth", CFrame.new(0, 0.95, -130), Vector3.new(mainW, 0.7, 120), true)
	Architect.Path(roads, "RoadSouth", CFrame.new(0, 0.95, 160), Vector3.new(mainW, 0.7, 180), true)
	Architect.Path(roads, "RoadEast", CFrame.new(130, 0.95, 0), Vector3.new(120, 0.7, mainW), true)
	Architect.Path(roads, "RoadWest", CFrame.new(-130, 0.95, 0), Vector3.new(120, 0.7, mainW), true)

	-- Spawn avenue
	Architect.Path(roads, "AvenueSpawn", CFrame.new(0, 0.95, 240), Vector3.new(mainW + 4, 0.7, 100), true)

	-- Sell / rebirth connectors
	MapUtil.SpurRoad(roads, Vector3.new(60, 0, 60), Vector3.new(85, 0, 85), 14)
	MapUtil.SpurRoad(roads, Vector3.new(85, 0, 100), Vector3.new(100, 0, 180), 14)
	MapUtil.SpurRoad(roads, Vector3.new(160, 0, 40), Vector3.new(250, 0, 100), 14) -- to black market

	-- Nest spokes from ring to each nest
	for _, nest in MasterLayout.Nests do
		local from = Vector3.new(nest.X, 0, nest.Z).Unit * (ringR + 10)
		if nest.X == 0 and nest.Z == 0 then
			from = Vector3.new(0, 0, -ringR)
		end
		-- Stabilize unit for axis-aligned nests
		local dir = Vector3.new(nest.X, 0, nest.Z)
		if dir.Magnitude < 1 then
			dir = Vector3.new(0, 0, -1)
		else
			dir = dir.Unit
		end
		from = dir * (ringR + 8)
		MapUtil.SpurRoad(roads, from, Vector3.new(nest.X, 0, nest.Z), nestW, Color3.fromRGB(75, 72, 90))
		-- Path lamps along spoke
		for t = 0.25, 0.9, 0.25 do
			local p = from:Lerp(Vector3.new(nest.X, 0, nest.Z), t)
			Architect.Lantern(roads, CFrame.new(p.X + 8, 0, p.Z), Color3.fromRGB(255, 220, 150))
		end
	end

	-- District highways
	local districts = {
		{ MasterLayout.Districts.EmeraldGardens, "FOREST →", Color3.fromRGB(80, 220, 120) },
		{ MasterLayout.Districts.Harbor, "HARBOR →", GameInfo.Theme.Cyan },
		{ MasterLayout.Districts.CrystalCaverns, "CAVERNS →", Color3.fromRGB(180, 120, 255) },
		{ MasterLayout.Districts.EventArena, "ARENA →", Color3.fromRGB(255, 140, 50) },
	}
	for _, d in districts do
		local dest = Vector3.new(d[1].X, 0, d[1].Z)
		local edge = dest.Unit * (ringR + 20)
		MapUtil.SpurRoad(roads, edge, dest, distW, Color3.fromRGB(60, 62, 78))
		local mid = edge:Lerp(dest, 0.35)
		MapUtil.SignPost(roads, CFrame.new(mid.X, 1, mid.Z), d[2], d[3])
		Architect.Lantern(roads, CFrame.new(mid.X + 10, 0, mid.Z), d[3])
	end

	-- Sky launch road north
	MapUtil.SpurRoad(
		roads,
		Vector3.new(0, 0, -ringR - 10),
		Vector3.new(0, 0, MasterLayout.Districts.SkyLaunch.Z),
		16,
		Color3.fromRGB(90, 80, 120)
	)
	MapUtil.SignPost(roads, CFrame.new(12, 1, -280), "SKY NEST ↑", GameInfo.Theme.Gold)

	-- Crosswalk markings near plaza exits
	for _, z in { -100, 100 } do
		MapUtil.Part({
			Name = "Crosswalk",
			Parent = roads,
			Size = Vector3.new(mainW, 0.25, 8),
			CFrame = CFrame.new(0, 1.25, z),
			Color = Color3.fromRGB(240, 240, 250),
			Material = Enum.Material.SmoothPlastic,
			CanCollide = false,
			Transparency = 0.3,
		})
	end
	for _, x in { -100, 100 } do
		MapUtil.Part({
			Name = "Crosswalk",
			Parent = roads,
			Size = Vector3.new(8, 0.25, mainW),
			CFrame = CFrame.new(x, 1.25, 0),
			Color = Color3.fromRGB(240, 240, 250),
			Material = Enum.Material.SmoothPlastic,
			CanCollide = false,
			Transparency = 0.3,
		})
	end

	return roads
end

return MapRoads
