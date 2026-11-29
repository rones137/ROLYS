-- Monetization stubs. Paste real Creator Hub IDs into GameInfo.Passes / Products (Id = 0 → your ID).
-- Never prompt purchases with fake IDs while Enabled = false.

local MonetizationConfig = {
	Enabled = false,

	GamePasses = {
		{ Key = "Cash2x", Name = "2x Cash", Robux = 399, Description = "Double cash gains" },
		{ Key = "NestSlots", Name = "+3 Nest Slots", Robux = 199, Description = "Extra nest capacity" },
		{ Key = "FastSneakers", Name = "Fast Sneakers", Robux = 99, Description = "Permanent speed boost" },
	},

	DeveloperProducts = {
		{ Key = "LuckyHatch", Name = "Lucky Hatch", Robux = 49, Effect = "LuckBoost", Minutes = 10 },
		{ Key = "Cash5k", Name = "$5,000 Cash", Robux = 49, Cash = 5000 },
		{ Key = "Cash75k", Name = "$75,000 Cash", Robux = 299, Cash = 75000 },
		{ Key = "Cash1M", Name = "$1,000,000 Cash", Robux = 1999, Cash = 1000000 },
		{ Key = "InstantMythic", Name = "Instant Mythic Egg", Robux = 299, Rarity = "Mythic" },
		{ Key = "StarterPack", Name = "Starter Pack", Robux = 149, Cash = 2500, Rarity = "Rare" },
	},

	Rules = {
		NoUnbeatableDefense = true,
		NoAutoSteal = true,
		NoTheftImmunityPass = true,
		CosmeticsPreferred = true,
	},
}

return MonetizationConfig
