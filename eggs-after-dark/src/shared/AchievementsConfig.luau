local AchievementsConfig = {
	List = {
		{ Id = "first_hatch", Title = "FIRST HATCH", Description = "Hatch your first egg.", Stat = "Hatched", Target = 1, RewardCash = 50, TitleUnlock = "Egg Employee" },
		{ Id = "night_thief", Title = "NIGHT THIEF", Description = "Successfully steal your first egg.", Stat = "StolenSuccess", Target = 1, RewardCash = 75, TitleUnlock = "Shell Criminal" },
		{ Id = "master_thief", Title = "MASTER THIEF", Description = "Successfully steal 50 eggs.", Stat = "StolenSuccess", Target = 50, RewardCash = 2000, TitleUnlock = "Night Menace" },
		{ Id = "golden_touch", Title = "GOLDEN TOUCH", Description = "Discover a Golden mutation.", Stat = "GoldenMutation", Target = 1, RewardCash = 200, TitleUnlock = "Golden Touch" },
		{ Id = "myth_hunter", Title = "MYTH HUNTER", Description = "Discover a Mythic creature.", Stat = "MythicDiscover", Target = 1, RewardCash = 500, TitleUnlock = "Myth Hunter" },
		{ Id = "city_legend", Title = "CITY LEGEND", Description = "Reach level 15.", Stat = "Level", Target = 15, RewardCash = 1500, TitleUnlock = "Omelette Overlord" },
		{ Id = "survivor", Title = "SURVIVOR", Description = "Survive 10 nights.", Stat = "NightsSurvived", Target = 10, RewardCash = 400, TitleUnlock = "The Uncrackable" },
		{ Id = "collector", Title = "COLLECTOR", Description = "Discover 25 creatures.", Stat = "DiscoverCount", Target = 25, RewardCash = 2500, TitleUnlock = "Certified Egg Goblin" },
		{ Id = "home_sweet", Title = "HOME SWEET HOME", Description = "Buy 10 nest upgrades.", Stat = "UpgradesBought", Target = 10, RewardCash = 800, TitleUnlock = "Nest Architect" },
		{ Id = "rebirth1", Title = "GO UNDERGROUND", Description = "Rebirth once.", Stat = "Rebirths", Target = 1, RewardCash = 0, TitleUnlock = "Underground" },
	},
}

function AchievementsConfig.Get(id: string)
	for _, a in AchievementsConfig.List do
		if a.Id == id then
			return a
		end
	end
	return nil
end

return AchievementsConfig
