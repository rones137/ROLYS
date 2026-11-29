local QuestsConfig = {
	DailyPool = {
		{ Id = "hatch5", Title = "Hatch 5 Eggs", Description = "Hatch five eggs today.", Stat = "Hatched", Target = 5, RewardCash = 150, RewardXP = 40 },
		{ Id = "sell10", Title = "Market Runner", Description = "Sell 10 eggs.", Stat = "Sold", Target = 10, RewardCash = 200, RewardXP = 40 },
		{ Id = "steal1", Title = "First Heist", Description = "Successfully steal 1 egg.", Stat = "StolenSuccess", Target = 1, RewardCash = 175, RewardXP = 50 },
		{ Id = "stash2", Title = "Clean Getaway", Description = "Stash 2 stolen eggs.", Stat = "StolenSuccess", Target = 2, RewardCash = 250, RewardXP = 60 },
		{ Id = "cash500", Title = "Cash Flow", Description = "Earn $500 total cash gains (tracked via sells).", Stat = "Sold", Target = 8, RewardCash = 100, RewardXP = 35 },
		{ Id = "survive2", Title = "Night Owl", Description = "Survive 2 night cycles.", Stat = "NightsSurvived", Target = 2, RewardCash = 120, RewardXP = 45 },
		{ Id = "discover1", Title = "New Friend", Description = "Discover a new creature.", Stat = "DiscoverSession", Target = 1, RewardCash = 180, RewardXP = 55 },
		{ Id = "event1", Title = "Show Up", Description = "Join 1 night event.", Stat = "EventsJoined", Target = 1, RewardCash = 140, RewardXP = 40 },
	},
	WeeklyPool = {
		{ Id = "steal20", Title = "Master Thief Week", Description = "Steal 20 eggs this week.", Stat = "StolenSuccess", Target = 20, RewardCash = 1500, RewardXP = 200 },
		{ Id = "hatch50", Title = "Hatch Factory", Description = "Hatch 50 eggs.", Stat = "Hatched", Target = 50, RewardCash = 1200, RewardXP = 180 },
		{ Id = "discover10", Title = "Collector Spree", Description = "Discover 10 creatures.", Stat = "DiscoverSession", Target = 10, RewardCash = 2000, RewardXP = 250 },
		{ Id = "events5", Title = "Event Hopper", Description = "Join 5 events.", Stat = "EventsJoined", Target = 5, RewardCash = 1000, RewardXP = 160 },
	},
}

return QuestsConfig
