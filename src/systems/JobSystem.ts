import { IJobTemplate } from '../types';
import { GameState } from '../core/GameState';
import { IJob } from '../types';

export const JOB_CATALOG: IJobTemplate[] = [
    // Tier 1 — Basic ops
    { key: 'crypto_basic', job_type: '⛏️ Crypto Mining', vram_usage: 2, compute_usage: 5, income_per_tick: 2, tier: 1 },
    { key: 'render_basic', job_type: '🎨 3D Rendering (SD)', vram_usage: 3, compute_usage: 8, income_per_tick: 3.5, tier: 1 },
    { key: 'transcode', job_type: '📹 Video Transcode', vram_usage: 1, compute_usage: 4, income_per_tick: 1.5, tier: 1 },
    // Tier 2 — Consumer
    { key: 'ai_training', job_type: '🧠 AI Training', vram_usage: 6, compute_usage: 20, income_per_tick: 12, tier: 2 },
    { key: 'crypto_adv', job_type: '⛏️ Advanced Mining', vram_usage: 4, compute_usage: 15, income_per_tick: 8, tier: 2 },
    { key: 'streaming', job_type: '📺 Live Streaming', vram_usage: 4, compute_usage: 10, income_per_tick: 5, tier: 2 },
    { key: 'game_server', job_type: '🎮 Game Server Host', vram_usage: 3, compute_usage: 12, income_per_tick: 6, tier: 2 },
    // Tier 3 — Prosumer
    { key: 'ai_inference', job_type: '🤖 AI Inference', vram_usage: 16, compute_usage: 50, income_per_tick: 35, tier: 3 },
    { key: 'render_4k', job_type: '🎬 4K Film Render', vram_usage: 20, compute_usage: 60, income_per_tick: 45, tier: 3 },
    { key: 'weather_sim', job_type: '🌦️ Weather Sim', vram_usage: 12, compute_usage: 40, income_per_tick: 25, tier: 3 },
    // Tier 4 — Datacenter
    { key: 'llm_hosting', job_type: '💬 LLM Hosting', vram_usage: 40, compute_usage: 150, income_per_tick: 120, tier: 4 },
    { key: 'scientific', job_type: '🔬 Scientific Sim', vram_usage: 30, compute_usage: 200, income_per_tick: 100, tier: 4 },
    { key: 'cloud_gpu', job_type: '☁️ Cloud GPU Rental', vram_usage: 50, compute_usage: 180, income_per_tick: 140, tier: 4 },
    // Tier 5 — Exotic
    { key: 'agi_research', job_type: '🌌 AGI Research', vram_usage: 100, compute_usage: 500, income_per_tick: 400, tier: 5 },
    { key: 'quantum_sim', job_type: '⚛️ Quantum Simulation', vram_usage: 80, compute_usage: 400, income_per_tick: 350, tier: 5 },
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

        const availVRAM = state.getAvailableVRAMForGPU(gpuId);
        if (template.vram_usage > availVRAM) return null;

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
