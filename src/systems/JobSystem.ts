import { IJobTemplate } from '../types';
import { GameState } from '../core/GameState';
import { IJob } from '../types';

export const JOB_CATALOG: IJobTemplate[] = [
    // Tier 1
    { key: 'crypto_basic', job_type: 'Crypto Mining (Basic)', vram_usage: 2, compute_usage: 5, income_per_tick: 2, tier: 1 },
    { key: 'render_basic', job_type: 'Rendering (Low-res)', vram_usage: 3, compute_usage: 8, income_per_tick: 3.5, tier: 1 },
    // Tier 2
    { key: 'ai_training', job_type: 'AI Training', vram_usage: 6, compute_usage: 20, income_per_tick: 12, tier: 2 },
    { key: 'crypto_adv', job_type: 'Crypto Mining (Advanced)', vram_usage: 4, compute_usage: 15, income_per_tick: 8, tier: 2 },
    { key: 'streaming', job_type: 'Live Streaming', vram_usage: 4, compute_usage: 10, income_per_tick: 5, tier: 2 },
    // Tier 3
    { key: 'ai_inference', job_type: 'AI Inference Service', vram_usage: 16, compute_usage: 50, income_per_tick: 35, tier: 3 },
    { key: 'render_4k', job_type: 'Rendering (4K Film)', vram_usage: 20, compute_usage: 60, income_per_tick: 45, tier: 3 },
    // Tier 4
    { key: 'llm_hosting', job_type: 'LLM Hosting', vram_usage: 40, compute_usage: 150, income_per_tick: 120, tier: 4 },
    { key: 'scientific', job_type: 'Scientific Simulation', vram_usage: 30, compute_usage: 200, income_per_tick: 100, tier: 4 },
    // Tier 5
    { key: 'agi_research', job_type: 'AGI Research Cluster', vram_usage: 100, compute_usage: 500, income_per_tick: 400, tier: 5 },
];

export class JobSystem {
    getAvailableJobs(tierLevel: number): IJobTemplate[] {
        return JOB_CATALOG.filter((j) => j.tier <= tierLevel);
    }

    assignJob(state: GameState, gpuId: number, jobKey: string): IJob | null {
        const template = JOB_CATALOG.find((j) => j.key === jobKey);
        if (!template) return null;
        if (template.tier > state.player.tier_level) return null;

        const gpu = state.getGPUById(gpuId);
        if (!gpu || gpu.is_active === 0) return null;

        // Check VRAM availability
        const availVRAM = state.getAvailableVRAMForGPU(gpuId);
        if (template.vram_usage > availVRAM) return null;

        // Check compute availability
        const availCompute = state.getAvailableComputeForGPU(gpuId);
        if (template.compute_usage > availCompute) return null;

        const job = state.addJob({
            job_type: template.job_type,
            vram_usage: template.vram_usage,
            compute_usage: template.compute_usage,
            income_per_tick: template.income_per_tick,
            assigned_gpu_id: gpuId,
        });

        return job;
    }

    removeJob(state: GameState, jobId: number): boolean {
        const removed = state.removeJob(jobId);
        return removed !== undefined;
    }
}
