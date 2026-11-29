local EventsConfig = {
	NightEvents = {
		{
			Id = "BloodMoon",
			DisplayName = "BLOOD MOON",
			Description = "Eggs worth more. Steals are faster. Risk is high.",
			Weight = 12,
			EggValueMult = 2,
			StealHoldMult = 0.5,
			Tint = Color3.fromRGB(180, 30, 40),
			Beam = true,
		},
		{
			Id = "Blackout",
			DisplayName = "BLACKOUT",
			Description = "City lights die. Nest lights only. Stay sharp.",
			Weight = 10,
			BrightnessMult = 0.35,
			Tint = Color3.fromRGB(20, 20, 40),
		},
		{
			Id = "FogNight",
			DisplayName = "FOG NIGHT",
			Description = "Names fade in the mist. Rare loot may appear.",
			Weight = 10,
			FogDensity = 0.55,
			Tint = Color3.fromRGB(80, 90, 120),
		},
		{
			Id = "DoubleTrouble",
			DisplayName = "DOUBLE TROUBLE",
			Description = "Steal rewards up. Guards get spicy.",
			Weight = 10,
			StealRewardMult = 2,
			Tint = Color3.fromRGB(255, 100, 40),
		},
		{
			Id = "GoldenHour",
			DisplayName = "GOLDEN RUSH",
			Description = "Golden eggs spawn in the plaza AND arena!",
			Weight = 10,
			SpawnGoldenEgg = true,
			SpawnArenaGolden = true,
			Tint = Color3.fromRGB(255, 200, 60),
			Beam = true,
		},
		{
			Id = "LuckyNight",
			DisplayName = "LUCKY NIGHT",
			Description = "Mutation odds boosted for hatches tonight.",
			Weight = 10,
			MutationLuck = 1.5,
			Tint = Color3.fromRGB(120, 255, 180),
		},
		{
			Id = "EggRain",
			DisplayName = "EGG RAIN",
			Description = "Eggs fall across the Event Arena. Grab them!",
			Weight = 11,
			SpawnEggRain = true,
			ArenaCentered = true,
			Tint = Color3.fromRGB(255, 160, 220),
		},
		{
			Id = "PowerSurge",
			DisplayName = "POWER SURGE",
			Description = "Temporary speed boosts crackle through the streets.",
			Weight = 8,
			SpeedBoost = 1.25,
			Tint = Color3.fromRGB(80, 200, 255),
		},
		{
			Id = "SecuritySweep",
			DisplayName = "SECURITY SWEEP",
			Description = "Patrols increase. Safe zones matter.",
			Weight = 7,
			ExtraGuards = true,
			Tint = Color3.fromRGB(255, 80, 80),
		},
		{
			Id = "SkyNestLegend",
			DisplayName = "SKY NEST AWAKENING",
			Description = "A legendary egg appears on Sky Nest — RUSH NORTH!",
			Weight = 8,
			SpawnSkyLegendary = true,
			WakeDragon = true,
			Tint = Color3.fromRGB(180, 120, 255),
			Beam = true,
		},
		{
			Id = "MeteorEggs",
			DisplayName = "METEOR EGGS",
			Description = "Meteorites crash into the arena revealing eggs!",
			Weight = 8,
			SpawnMeteorEggs = true,
			Tint = Color3.fromRGB(255, 120, 40),
		},
		{
			Id = "KingOfNest",
			DisplayName = "KING OF THE NEST",
			Description = "Hold the arena center to earn cash pulses!",
			Weight = 7,
			KingOfNest = true,
			Tint = Color3.fromRGB(255, 220, 100),
		},
		{
			Id = "ChickenChaos",
			DisplayName = "CHICKEN CHAOS",
			Description = "Giant chickens stampede the arena!",
			Weight = 6,
			ChickenChaos = true,
			Tint = Color3.fromRGB(255, 200, 80),
		},
		{
			Id = "FreezeTag",
			DisplayName = "FREEZE TAG",
			Description = "Thieves vs defenders — get tagged and freeze!",
			Weight = 8,
			FreezeTag = true,
			Tint = Color3.fromRGB(140, 220, 255),
		},
	},
}

function EventsConfig.RollNightEvent(rng: Random?): any
	local random = rng or Random.new()
	local total = 0
	for _, e in EventsConfig.NightEvents do
		total += e.Weight
	end
	local roll = random:NextNumber() * total
	local acc = 0
	for _, e in EventsConfig.NightEvents do
		acc += e.Weight
		if roll <= acc then
			return e
		end
	end
	return EventsConfig.NightEvents[1]
end

function EventsConfig.Get(id: string)
	for _, e in EventsConfig.NightEvents do
		if e.Id == id then
			return e
		end
	end
	return nil
end

return EventsConfig
