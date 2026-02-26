import { GameState } from '../core/GameState';
import { IUpgrade } from '../types';

export interface IUpgradeDefinition {
    key: string;
    name: string;
    description: string;
    icon: string;
    baseCost: number;
    costScaling: number; // cost = baseCost * costScaling^level
    maxLevel: number;
    multiplierType: 'income' | 'efficiency' | 'cooling' | 'reliability' | 'capacity';
    baseMultiplier: number; // added per level
    tier: number;
}

export const UPGRADE_CATALOG: IUpgradeDefinition[] = [
    // Tier 1
    {
        key: 'overclock_basic',
        name: 'Basic Overclocking',
        description: '+10% income per level',
        icon: '⚡',
        baseCost: 200,
        costScaling: 1.6,
        maxLevel: 10,
        multiplierType: 'income',
        baseMultiplier: 0.10,
        tier: 1,
    },
    {
        key: 'cooling_fans',
        name: 'Better Cooling Fans',
        description: '-8% heat buildup per level',
        icon: '❄️',
        baseCost: 250,
        costScaling: 1.5,
        maxLevel: 10,
        multiplierType: 'cooling',
        baseMultiplier: 0.08,
        tier: 1,
    },
    {
        key: 'power_supply',
        name: 'Stable Power Supply',
        description: '+5% reliability per level',
        icon: '🔋',
        baseCost: 300,
        costScaling: 1.7,
        maxLevel: 8,
        multiplierType: 'reliability',
        baseMultiplier: 0.05,
        tier: 1,
    },
    // Tier 2
    {
        key: 'ai_optimizer',
        name: 'AI Job Optimizer',
        description: '+15% efficiency per level',
        icon: '🤖',
        baseCost: 1000,
        costScaling: 1.8,
        maxLevel: 8,
        multiplierType: 'efficiency',
        baseMultiplier: 0.15,
        tier: 2,
    },
    {
        key: 'liquid_cooling',
        name: 'Liquid Cooling System',
        description: '-12% heat buildup per level',
        icon: '💧',
        baseCost: 1500,
        costScaling: 1.6,
        maxLevel: 8,
        multiplierType: 'cooling',
        baseMultiplier: 0.12,
        tier: 2,
    },
    {
        key: 'rack_expansion',
        name: 'Rack Expansion Bay',
        description: '+2 GPU capacity per level',
        icon: '🏗️',
        baseCost: 800,
        costScaling: 2.0,
        maxLevel: 5,
        multiplierType: 'capacity',
        baseMultiplier: 2,
        tier: 2,
    },
    // Tier 3
    {
        key: 'quantum_optimizer',
        name: 'Quantum Optimizer',
        description: '+25% income per level',
        icon: '🔬',
        baseCost: 8000,
        costScaling: 2.0,
        maxLevel: 5,
        multiplierType: 'income',
        baseMultiplier: 0.25,
        tier: 3,
    },
    {
        key: 'immersion_cooling',
        name: 'Immersion Cooling',
        description: '-18% heat buildup per level',
        icon: '🧊',
        baseCost: 12000,
        costScaling: 1.8,
        maxLevel: 5,
        multiplierType: 'cooling',
        baseMultiplier: 0.18,
        tier: 3,
    },
    // Tier 4
    {
        key: 'neural_compiler',
        name: 'Neural Compiler',
        description: '+30% efficiency per level',
        icon: '🧠',
        baseCost: 50000,
        costScaling: 2.2,
        maxLevel: 5,
        multiplierType: 'efficiency',
        baseMultiplier: 0.30,
        tier: 4,
    },
    // Tier 5
    {
        key: 'singularity_core',
        name: 'Singularity Core',
        description: '+50% all income per level',
        icon: '✨',
        baseCost: 250000,
        costScaling: 2.5,
        maxLevel: 3,
        multiplierType: 'income',
        baseMultiplier: 0.50,
        tier: 5,
    },
];

export class UpgradeSystem {
    getAvailableUpgrades(tierLevel: number): IUpgradeDefinition[] {
        return UPGRADE_CATALOG.filter((u) => u.tier <= tierLevel);
    }

    getUpgradeLevel(state: GameState, upgradeKey: string): number {
        const u = state.upgrades.find((up) => up.upgrade_key === upgradeKey);
        return u ? u.level : 0;
    }

    getUpgradeCost(def: IUpgradeDefinition, currentLevel: number): number {
        return Math.floor(def.baseCost * Math.pow(def.costScaling, currentLevel));
    }

    buyUpgrade(state: GameState, upgradeKey: string): boolean {
        const def = UPGRADE_CATALOG.find((u) => u.key === upgradeKey);
        if (!def) return false;
        if (def.tier > state.player.tier_level) return false;

        const currentLevel = this.getUpgradeLevel(state, upgradeKey);
        if (currentLevel >= def.maxLevel) return false;

        const cost = this.getUpgradeCost(def, currentLevel);
        if (state.player.money < cost) return false;

        state.player.money -= cost;

        // Update or add upgrade record
        const existing = state.upgrades.find((u) => u.upgrade_key === upgradeKey);
        if (existing) {
            existing.level++;
            existing.multiplier_value = 1.0 + def.baseMultiplier * existing.level;
        } else {
            state.upgrades.push({
                id: state.upgrades.length + 1,
                upgrade_key: upgradeKey,
                level: 1,
                multiplier_value: 1.0 + def.baseMultiplier,
            });
        }

        console.log(`[UPGRADE] Purchased ${def.name} (Level ${currentLevel + 1}) for $${cost}`);
        return true;
    }

    getTotalIncomeMultiplier(state: GameState): number {
        let mult = 1.0;
        for (const u of state.upgrades) {
            const def = UPGRADE_CATALOG.find((d) => d.key === u.upgrade_key);
            if (def && (def.multiplierType === 'income')) {
                mult *= u.multiplier_value;
            }
        }
        return mult;
    }

    getTotalEfficiencyMultiplier(state: GameState): number {
        let mult = 1.0;
        for (const u of state.upgrades) {
            const def = UPGRADE_CATALOG.find((d) => d.key === u.upgrade_key);
            if (def && def.multiplierType === 'efficiency') {
                mult *= u.multiplier_value;
            }
        }
        return mult;
    }

    getCoolingBonus(state: GameState): number {
        let bonus = 0;
        for (const u of state.upgrades) {
            const def = UPGRADE_CATALOG.find((d) => d.key === u.upgrade_key);
            if (def && def.multiplierType === 'cooling') {
                bonus += def.baseMultiplier * u.level;
            }
        }
        return bonus; // Total heat reduction percentage
    }

    getReliabilityBonus(state: GameState): number {
        let bonus = 0;
        for (const u of state.upgrades) {
            const def = UPGRADE_CATALOG.find((d) => d.key === u.upgrade_key);
            if (def && def.multiplierType === 'reliability') {
                bonus += def.baseMultiplier * u.level;
            }
        }
        return Math.min(0.5, bonus); // Cap at 50% bonus
    }

    getMaxGPUCapacity(state: GameState): number {
        let base = 4; // Start with 4 GPU slots
        for (const u of state.upgrades) {
            const def = UPGRADE_CATALOG.find((d) => d.key === u.upgrade_key);
            if (def && def.multiplierType === 'capacity') {
                base += def.baseMultiplier * u.level;
            }
        }
        return base;
    }
}
