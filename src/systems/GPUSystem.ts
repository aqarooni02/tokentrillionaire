import { IGPUModel } from '../types';

// GPU models available per tier
export const GPU_CATALOG: IGPUModel[] = [
    // Tier 1 — Budget
    {
        key: 'gtx_1050',
        model_name: 'GTX 1050',
        vram: 4,
        compute_power: 10,
        heat_efficiency: 0.8,
        reliability: 0.95,
        purchase_cost: 150,
        tier: 1,
    },
    {
        key: 'gtx_1060',
        model_name: 'GTX 1060',
        vram: 6,
        compute_power: 18,
        heat_efficiency: 0.75,
        reliability: 0.93,
        purchase_cost: 300,
        tier: 1,
    },
    // Tier 2 — Consumer
    {
        key: 'rtx_2070',
        model_name: 'RTX 2070',
        vram: 8,
        compute_power: 35,
        heat_efficiency: 0.7,
        reliability: 0.92,
        purchase_cost: 800,
        tier: 2,
    },
    {
        key: 'rtx_3080',
        model_name: 'RTX 3080',
        vram: 10,
        compute_power: 55,
        heat_efficiency: 0.65,
        reliability: 0.90,
        purchase_cost: 1500,
        tier: 2,
    },
    // Tier 3 — Prosumer
    {
        key: 'rtx_4090',
        model_name: 'RTX 4090',
        vram: 24,
        compute_power: 120,
        heat_efficiency: 0.6,
        reliability: 0.88,
        purchase_cost: 4000,
        tier: 3,
    },
    {
        key: 'a6000',
        model_name: 'A6000',
        vram: 48,
        compute_power: 150,
        heat_efficiency: 0.55,
        reliability: 0.91,
        purchase_cost: 8000,
        tier: 3,
    },
    // Tier 4 — Datacenter
    {
        key: 'h100',
        model_name: 'H100',
        vram: 80,
        compute_power: 400,
        heat_efficiency: 0.5,
        reliability: 0.93,
        purchase_cost: 30000,
        tier: 4,
    },
    {
        key: 'a100',
        model_name: 'A100',
        vram: 80,
        compute_power: 350,
        heat_efficiency: 0.52,
        reliability: 0.94,
        purchase_cost: 25000,
        tier: 4,
    },
    // Tier 5 — Exotic
    {
        key: 'b200',
        model_name: 'B200',
        vram: 192,
        compute_power: 900,
        heat_efficiency: 0.45,
        reliability: 0.92,
        purchase_cost: 75000,
        tier: 5,
    },
];

import { GameState } from '../core/GameState';
import { IGPU } from '../types';

export class GPUSystem {
    getAvailableModels(tierLevel: number): IGPUModel[] {
        return GPU_CATALOG.filter((m) => m.tier <= tierLevel);
    }

    buyGPU(state: GameState, modelKey: string): IGPU | null {
        const model = GPU_CATALOG.find((m) => m.key === modelKey);
        if (!model) return null;
        if (model.tier > state.player.tier_level) return null;
        if (state.player.money < model.purchase_cost) return null;

        state.player.money -= model.purchase_cost;

        const gpu = state.addGPU({
            model_name: model.model_name,
            vram: model.vram,
            compute_power: model.compute_power,
            heat_efficiency: model.heat_efficiency,
            reliability: model.reliability,
            purchase_cost: model.purchase_cost,
            is_active: 1,
            current_heat: 0,
            current_load: 0,
            overclock_multiplier: 1.0, // Default 1.0
        });

        return gpu;
    }

    sellGPU(state: GameState, gpuId: number): number {
        const gpu = state.removeGPU(gpuId);
        if (!gpu) return 0;
        const refund = gpu.purchase_cost * 0.4;
        state.player.money += refund;
        return refund;
    }

    repairGPU(state: GameState, gpuId: number): boolean {
        const gpu = state.getGPUById(gpuId);
        if (!gpu || gpu.is_active === 1) return false;
        const repairCost = gpu.purchase_cost * 0.15;
        if (state.player.money < repairCost) return false;
        state.player.money -= repairCost;
        gpu.is_active = 1;
        gpu.current_heat = 0;
        gpu.overclock_multiplier = 1.0; // Reset overclock on crash
        return true;
    }
}
