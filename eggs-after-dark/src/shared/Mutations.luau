-- Hatch mutation roll: Golden ×2 (10%), Neon ×3 (4%), Void ×5 (1%). Rest Normal.
-- Lucky buff (luckBonus) multiplies non-Normal weights.

local Mutations = {
	List = {
		{ Id = "Normal", DisplayName = "Normal", Multiplier = 1, Weight = 85, Color = Color3.fromRGB(230, 230, 230) },
		{ Id = "Golden", DisplayName = "Golden", Multiplier = 2, Weight = 10, Color = Color3.fromRGB(230, 185, 70) },
		{ Id = "Neon", DisplayName = "Neon", Multiplier = 3, Weight = 4, Color = Color3.fromRGB(90, 210, 200) },
		{ Id = "Void", DisplayName = "Void", Multiplier = 5, Weight = 1, Color = Color3.fromRGB(70, 40, 110) },
	},
}

function Mutations.Get(id: string)
	for _, m in Mutations.List do
		if m.Id == id then
			return m
		end
	end
	-- Legacy mutations from older saves map to closest new tier
	local legacy = {
		Frozen = "Neon",
		Toxic = "Neon",
		Shadow = "Void",
		Rainbow = "Void",
		Cosmic = "Void",
		Prismatic = "Void",
	}
	local mapped = legacy[id]
	if mapped then
		return Mutations.Get(mapped)
	end
	return Mutations.List[1]
end

function Mutations.Roll(rng: Random?, luckBonus: number?): string
	local random = rng or Random.new()
	local bonus = luckBonus or 0
	local total = 0
	local weights = {}
	for i, m in Mutations.List do
		local w = m.Weight
		if m.Id ~= "Normal" then
			w = w * (1 + bonus)
		end
		weights[i] = w
		total += w
	end
	local roll = random:NextNumber() * total
	local acc = 0
	for i, w in weights do
		acc += w
		if roll <= acc then
			return Mutations.List[i].Id
		end
	end
	return "Normal"
end

return Mutations
