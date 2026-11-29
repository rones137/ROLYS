--[[
	Official Eggs After Dark master layout.
	Single source of truth for world coordinates (concept map).
	North = -Z, South = +Z, East = +X, West = -X.
]]

local MasterLayout = {
	Version = 15,
	MapName = "EggCity_NeonNest_v15",

	Plaza = {
		Center = Vector3.new(0, 0, 0),
		Radius = 90,
		RingRoadRadius = 105,
		RingRoadWidth = 22,
	},

	Buildings = {
		Emporium = { X = 0, Z = -160, Size = Vector3.new(70, 18, 56) },
		ShopPad = { X = 0, Z = -125 },
		MutationLab = { X = 160, Z = 0, Size = Vector3.new(60, 16, 50) },
		LabPad = { X = 125, Z = 0 },
		Museum = { X = -160, Z = 0, Size = Vector3.new(66, 18, 54) },
		MuseumPad = { X = -125, Z = 0 },
		NightMarket = { X = 0, Z = 160, Size = Vector3.new(72, 15, 58) },
		MarketPad = { X = 0, Z = 125 },
	},

	Economy = {
		SellPad = { X = 85, Z = 85 },
		RebirthShrine = { X = 100, Z = 200 },
		RebirthPad = { X = 100, Z = 180 },
	},

	Arrival = {
		Spawn = { X = 0, Z = 240 },
		SouthGate = { X = 0, Z = 280 },
	},

	Attractions = {
		DailyRewards = { X = -80, Z = -100 },
		QuestBoard = { X = -100, Z = 100 },
		WantedBoard = { X = -180, Z = 100 },
		StreakShrine = { X = 100, Z = -100 },
		Radio = { X = -180, Z = -100 },
		Lottery = { X = 180, Z = -100 },
		Arcade = { X = 180, Z = 100 },
		WishFountain = { X = -100, Z = -180 },
		Moonbeam = { X = 100, Z = -180 },
		HopStation = { X = 180, Z = 180 },
	},

	BlackMarket = { X = 250, Z = 100 },

	Nests = {
		{ Id = 1, X = 0, Z = -300, Accent = Color3.fromRGB(255, 210, 120) },
		{ Id = 2, X = 212, Z = -212, Accent = Color3.fromRGB(120, 220, 255) },
		{ Id = 3, X = 300, Z = 0, Accent = Color3.fromRGB(140, 255, 160) },
		{ Id = 4, X = 212, Z = 212, Accent = Color3.fromRGB(255, 140, 180) },
		{ Id = 5, X = 0, Z = 300, Accent = Color3.fromRGB(200, 140, 255) },
		{ Id = 6, X = -212, Z = 212, Accent = Color3.fromRGB(255, 170, 90) },
		{ Id = 7, X = -300, Z = 0, Accent = Color3.fromRGB(120, 180, 255) },
		{ Id = 8, X = -212, Z = -212, Accent = Color3.fromRGB(255, 230, 140) },
	},

	Districts = {
		EmeraldGardens = { X = -450, Z = -350 },
		Harbor = { X = 450, Z = 350 },
		CrystalCaverns = { X = 450, Z = -350 },
		EventArena = { X = -450, Z = 350 },
		SkyNest = { X = 0, Z = -500, Y = 200 },
		-- North of Nest1 (0,-300) with clearance — was -320 and clipped the nest
		SkyLaunch = { X = 0, Z = -345 },
	},

	Paths = {
		MainWidth = 22,
		SecondaryWidth = 14,
		NestSpokeWidth = 16,
		DistrictWidth = 18,
	},

	-- Safe teleport stand positions (validated clear pads)
	Teleports = {
		Plaza = CFrame.new(0, 6, 35),
		Shop = CFrame.new(0, 6, -115),
		Lab = CFrame.new(115, 6, 0),
		Museum = CFrame.new(-115, 6, 0),
		NightMarket = CFrame.new(0, 6, 115),
		Sell = CFrame.new(85, 6, 95),
		Rebirth = CFrame.new(100, 6, 170),
		Spawn = CFrame.new(0, 6, 240),
		BlackMarket = CFrame.new(240, 6, 100),
		Gardens = CFrame.new(-450, 6, -330),
		Harbor = CFrame.new(450, 6, 330),
		Caverns = CFrame.new(430, 6, -350),
		Arena = CFrame.new(-450, 6, 330),
		SkyNest = CFrame.new(0, 210, -500),
		Nest1 = CFrame.new(0, 6, -285),
		Nest2 = CFrame.new(200, 6, -200),
		Nest3 = CFrame.new(285, 6, 0),
		Nest4 = CFrame.new(200, 6, 200),
		Nest5 = CFrame.new(0, 6, 285),
		Nest6 = CFrame.new(-200, 6, 200),
		Nest7 = CFrame.new(-285, 6, 0),
		Nest8 = CFrame.new(-200, 6, -200),
	},

	Lighting = {
		ClockTime = 20.0,
		Brightness = 2.45,
		Ambient = Color3.fromRGB(85, 88, 125),
		OutdoorAmbient = Color3.fromRGB(115, 118, 155),
		FogColor = Color3.fromRGB(50, 55, 90),
		AtmosphereDensity = 0.16,
		AtmosphereColor = Color3.fromRGB(100, 110, 160),
		BloomIntensity = 0.35,
		BloomThreshold = 1.2,
		BloomSize = 14,
		Saturation = 0.08,
		Contrast = 0.03,
		Tint = Color3.fromRGB(240, 235, 255),
	},
}

function MasterLayout.XZ(entry: { X: number, Z: number, Y: number? }, y: number?): Vector3
	return Vector3.new(entry.X, y or entry.Y or 0, entry.Z)
end

function MasterLayout.CF(entry: { X: number, Z: number, Y: number? }, y: number?): CFrame
	return CFrame.new(MasterLayout.XZ(entry, y))
end

return MasterLayout
