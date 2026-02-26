import { GameState } from '../core/GameState';

export class EconomySystem {
    /**
     * Calculate net income per tick for the current state.
     * Income from all active jobs minus maintenance costs.
     * Factoring in upgrades, events, and prestige.
     */
    calculateNetIncome(state: GameState): number {
        const incomeMultiplier = state.getIncomeMultiplier();
        const efficiencyMultiplier = state.getEfficiencyMultiplier();
        const prestigeMultiplier = 1.0 + (state.player.prestige_points * 0.05);

        let totalIncome = 0;
        let totalMaintenance = 0;

        for (const gpu of state.gpus) {
            if (gpu.is_active === 0) continue;

            const jobs = state.getJobsForGPU(gpu.id);
            for (const job of jobs) {
                totalIncome += job.income_per_tick * efficiencyMultiplier;
            }

            // Maintenance cost: scales with GPU cost and current load
            const baseCompute = gpu.compute_power;
            const currentCompute = baseCompute * (gpu.overclock_multiplier || 1.0);
            const loadRatio = jobs.reduce((s, j) => s + j.compute_usage, 0) / currentCompute;
            const ocPenalty = Math.pow(gpu.overclock_multiplier || 1.0, 2.0);
            const maintenanceCost = (gpu.purchase_cost * 0.001) * Math.max(0.1, loadRatio) * ocPenalty;
            totalMaintenance += maintenanceCost;
        }

        // Facility AC Cost: each 1% of AC costs $0.5 / tick scaling with tier
        const acCost = (state.player.facility_ac_power || 0) * 0.5 * state.player.tier_level;
        totalMaintenance += acCost;

        return (totalIncome * incomeMultiplier * prestigeMultiplier) - totalMaintenance;
    }

    /**
     * Get breakdown of income sources
     */
    getIncomeBreakdown(state: GameState): {
        gross: number;
        maintenance: number;
        net: number;
        multipliers: { income: number; efficiency: number; prestige: number };
    } {
        const incomeMultiplier = state.getIncomeMultiplier();
        const efficiencyMultiplier = state.getEfficiencyMultiplier();
        const prestigeMultiplier = 1.0 + (state.player.prestige_points * 0.05);

        let gross = 0;
        let maintenance = 0;

        for (const gpu of state.gpus) {
            if (gpu.is_active === 0) continue;
            const jobs = state.getJobsForGPU(gpu.id);
            for (const job of jobs) {
                gross += job.income_per_tick * efficiencyMultiplier;
            }
            const currentCompute = gpu.compute_power * (gpu.overclock_multiplier || 1.0);
            const loadRatio = jobs.reduce((s, j) => s + j.compute_usage, 0) / currentCompute;
            const ocPenalty = Math.pow(gpu.overclock_multiplier || 1.0, 2.0);
            maintenance += (gpu.purchase_cost * 0.001) * Math.max(0.1, loadRatio) * ocPenalty;
        }

        // Add AC costs
        const acCost = (state.player.facility_ac_power || 0) * 0.5 * state.player.tier_level;
        maintenance += acCost;

        gross *= incomeMultiplier * prestigeMultiplier;

        return {
            gross,
            maintenance,
            net: gross - maintenance,
            multipliers: {
                income: incomeMultiplier,
                efficiency: efficiencyMultiplier,
                prestige: prestigeMultiplier,
            },
        };
    }
}
