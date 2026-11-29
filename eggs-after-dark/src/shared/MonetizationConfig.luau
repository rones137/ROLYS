-- Monetization is DISABLED until ProductIds are filled with real values.
-- Never prompt purchases with fake IDs.

local MonetizationConfig = {
	Enabled = false,

	GamePasses = {
		-- { Id = 0, Name = "VIP", Description = "Nest glow +10% sell" },
		-- { Id = 0, Name = "2x Cash", Description = "Double cash gains" },
		-- { Id = 0, Name = "Extra Slots", Description = "+3 egg slots" },
		-- { Id = 0, Name = "Fast Sneakers", Description = "Speed boost" },
	},

	DeveloperProducts = {
		-- { Id = 0, Name = "Cash Pack S", Cash = 500 },
		-- { Id = 0, Name = "Escape Card", Effect = "TeleportHome" },
		-- { Id = 0, Name = "Lucky Hatch", Effect = "LuckBoost", Minutes = 10 },
	},

	Rules = {
		NoUnbeatableDefense = true,
		NoAutoSteal = true,
		NoTheftImmunityPass = true,
		CosmeticsPreferred = true,
	},
}

return MonetizationConfig
