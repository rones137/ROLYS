local EventsConfig = {
	NightEvents = {
		{
			Id = "BloodMoon",
			DisplayName = "BLOOD MOON",
			Description = "Eggs worth more. Steals are faster. Risk is high.",
			Weight = 14,
			EggValueMult = 2,
			StealHoldMult = 0.5,
			Tint = Color3.fromRGB(180, 30, 40),
		},
		{
			Id = "Blackout",
			DisplayName = "BLACKOUT",
			Description = "City lights die. Nest lights only. Stay sharp.",
			Weight = 12,
			BrightnessMult = 0.35,
			Tint = Color3.fromRGB(20, 20, 40),
		},
		{
			Id = "FogNight",
			DisplayName = "FOG NIGHT",
			Description = "Names fade in the mist. Rare loot may appear.",
			Weight = 12,
			FogDensity = 0.55,
			Tint = Color3.fromRGB(80, 90, 120),
		},
		{
			Id = "DoubleTrouble",
			DisplayName = "DOUBLE TROUBLE",
			Description = "Steal rewards up. Guards get spicy.",
			Weight = 12,
			StealRewardMult = 2,
			Tint = Color3.fromRGB(255, 100, 40),
		},
		{
			Id = "GoldenHour",
			DisplayName = "GOLDEN HOUR",
			Description = "A Golden Egg event may spawn in the plaza.",
			Weight = 10,
			SpawnGoldenEgg = true,
			Tint = Color3.fromRGB(255, 200, 60),
		},
		{
			Id = "LuckyNight",
			DisplayName = "LUCKY NIGHT",
			Description = "Mutation odds boosted for hatches tonight.",
			Weight = 12,
			MutationLuck = 1.5,
			Tint = Color3.fromRGB(120, 255, 180),
		},
		{
			Id = "EggRain",
			DisplayName = "EGG RAIN",
			Description = "Eggs fall across the city. Grab them!",
			Weight = 10,
			SpawnEggRain = true,
			Tint = Color3.fromRGB(255, 160, 220),
		},
		{
			Id = "PowerSurge",
			DisplayName = "POWER SURGE",
			Description = "Temporary speed boosts crackle through the streets.",
			Weight = 10,
			SpeedBoost = 1.25,
			Tint = Color3.fromRGB(80, 200, 255),
		},
		{
			Id = "SecuritySweep",
			DisplayName = "SECURITY SWEEP",
			Description = "Patrols increase. Safe zones matter.",
			Weight = 8,
			ExtraGuards = true,
			Tint = Color3.fromRGB(255, 80, 80),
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
