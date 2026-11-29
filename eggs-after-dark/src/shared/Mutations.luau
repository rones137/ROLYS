local Mutations = {
	List = {
		{ Id = "Normal", DisplayName = "Normal", Multiplier = 1, Weight = 70, Color = Color3.fromRGB(230, 230, 230) },
		{ Id = "Golden", DisplayName = "Golden", Multiplier = 2, Weight = 12, Color = Color3.fromRGB(255, 200, 60) },
		{ Id = "Neon", DisplayName = "Neon", Multiplier = 3, Weight = 7, Color = Color3.fromRGB(80, 255, 220) },
		{ Id = "Frozen", DisplayName = "Frozen", Multiplier = 2.5, Weight = 5, Color = Color3.fromRGB(160, 220, 255) },
		{ Id = "Toxic", DisplayName = "Toxic", Multiplier = 3, Weight = 3.5, Color = Color3.fromRGB(120, 255, 80) },
		{ Id = "Shadow", DisplayName = "Shadow", Multiplier = 4, Weight = 1.5, Color = Color3.fromRGB(60, 40, 90) },
		{ Id = "Rainbow", DisplayName = "Rainbow", Multiplier = 5, Weight = 0.6, Color = Color3.fromRGB(255, 120, 200) },
		{ Id = "Void", DisplayName = "Void", Multiplier = 6, Weight = 0.25, Color = Color3.fromRGB(80, 20, 120) },
		{ Id = "Cosmic", DisplayName = "Cosmic", Multiplier = 8, Weight = 0.12, Color = Color3.fromRGB(140, 180, 255) },
		{ Id = "Prismatic", DisplayName = "Prismatic", Multiplier = 10, Weight = 0.03, Color = Color3.fromRGB(255, 255, 255) },
	},
}

function Mutations.Get(id: string)
	for _, m in Mutations.List do
		if m.Id == id then
			return m
		end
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
