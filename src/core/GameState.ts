import { IGameState, IPlayerState, IGPU, IJob, IUpgrade, IActiveEvent } from '../types';

export class GameState {
    player: IPlayerState;
    gpus: IGPU[];
    jobs: IJob[];
    upgrades: IUpgrade[];
    activeEvents: IActiveEvent[];

    // Runtime counters (not persisted directly)
    private nextGpuId: number = 1;
    private nextJobId: number = 1;

    constructor() {
        this.player = {
            id: 1,
            money: 500,
            lifetime_earnings: 0,
            tier_level: 1,
            tick_time: 0,
            prestige_points: 0,
            last_tick_timestamp: Date.now(),
            facility_ac_power: 0, // Starts at 0%
        };
        this.gpus = [];
        this.jobs = [];
        this.upgrades = [];
        this.activeEvents = [];
    }

    loadFrom(state: IGameState): void {
        this.player = { ...state.player };
        this.gpus = state.gpus.map((g) => ({ ...g }));
        this.jobs = state.jobs.map((j) => ({ ...j }));
        this.upgrades = state.upgrades.map((u) => ({ ...u }));

        // Compute next IDs
        this.nextGpuId = this.gpus.length > 0 ? Math.max(...this.gpus.map((g) => g.id)) + 1 : 1;
        this.nextJobId = this.jobs.length > 0 ? Math.max(...this.jobs.map((j) => j.id)) + 1 : 1;
    }

    toSerializable(): IGameState {
        return {
            player: { ...this.player },
            gpus: this.gpus.map((g) => ({ ...g })),
            jobs: this.jobs.map((j) => ({ ...j })),
            upgrades: this.upgrades.map((u) => ({ ...u })),
        };
    }

    addGPU(gpu: Omit<IGPU, 'id'>): IGPU {
        const newGpu: IGPU = { ...gpu, id: this.nextGpuId++ };
        this.gpus.push(newGpu);
        return newGpu;
    }

    removeGPU(id: number): IGPU | undefined {
        const idx = this.gpus.findIndex((g) => g.id === id);
        if (idx === -1) return undefined;
        // Also remove associated jobs
        this.jobs = this.jobs.filter((j) => j.assigned_gpu_id !== id);
        return this.gpus.splice(idx, 1)[0];
    }

    addJob(job: Omit<IJob, 'id'>): IJob {
        const newJob: IJob = { ...job, id: this.nextJobId++ };
        this.jobs.push(newJob);
        return newJob;
    }

    removeJob(id: number): IJob | undefined {
        const idx = this.jobs.findIndex((j) => j.id === id);
        if (idx === -1) return undefined;
        return this.jobs.splice(idx, 1)[0];
    }

    getGPUById(id: number): IGPU | undefined {
        return this.gpus.find((g) => g.id === id);
    }

    getJobsForGPU(gpuId: number): IJob[] {
        return this.jobs.filter((j) => j.assigned_gpu_id === gpuId);
    }

    getActiveGPUs(): IGPU[] {
        return this.gpus.filter((g) => g.is_active === 1);
    }

    getTotalComputeCapacity(): number {
        return this.getActiveGPUs().reduce((sum, g) => sum + g.compute_power, 0);
    }

    getTotalComputeUsed(): number {
        const activeGpuIds = new Set(this.getActiveGPUs().map((g) => g.id));
        return this.jobs
            .filter((j) => activeGpuIds.has(j.assigned_gpu_id))
            .reduce((sum, j) => sum + j.compute_usage, 0);
    }

    getUtilization(): number {
        const capacity = this.getTotalComputeCapacity();
        if (capacity === 0) return 0;
        return Math.min(1, this.getTotalComputeUsed() / capacity);
    }

    getTotalVRAMForGPU(gpuId: number): number {
        return this.getJobsForGPU(gpuId).reduce((sum, j) => sum + j.vram_usage, 0);
    }

    getAvailableVRAMForGPU(gpuId: number): number {
        const gpu = this.getGPUById(gpuId);
        if (!gpu) return 0;
        return gpu.vram - this.getTotalVRAMForGPU(gpuId);
    }

    getAvailableComputeForGPU(gpuId: number): number {
        const gpu = this.getGPUById(gpuId);
        if (!gpu) return 0;
        const used = this.getJobsForGPU(gpuId).reduce((sum, j) => sum + j.compute_usage, 0);
        return gpu.compute_power - used;
    }

    getIncomeMultiplier(): number {
        let mult = 1.0;
        // Apply income-type upgrade multipliers only
        const incomeUpgradeKeys = new Set(['overclock_basic', 'quantum_optimizer', 'singularity_core']);
        for (const u of this.upgrades) {
            if (incomeUpgradeKeys.has(u.upgrade_key)) {
                mult *= u.multiplier_value;
            }
        }
        // Apply active event multipliers for income
        for (const ae of this.activeEvents) {
            if (ae.event.multiplier_type === 'income') {
                mult *= ae.event.multiplier_value;
            }
        }
        return mult;
    }

    getEfficiencyMultiplier(): number {
        let mult = 1.0;
        // Apply efficiency-type upgrade multipliers
        const effUpgradeKeys = new Set(['ai_optimizer', 'neural_compiler']);
        for (const u of this.upgrades) {
            if (effUpgradeKeys.has(u.upgrade_key)) {
                mult *= u.multiplier_value;
            }
        }
        // Apply active event multipliers for efficiency
        for (const ae of this.activeEvents) {
            if (ae.event.multiplier_type === 'efficiency') {
                mult *= ae.event.multiplier_value;
            }
        }
        return mult;
    }

}
