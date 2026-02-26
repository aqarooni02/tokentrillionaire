// ===== Player State =====
export interface IPlayerState {
    id: number;
    money: number;
    lifetime_earnings: number;
    tier_level: number;
    tick_time: number;
    prestige_points: number;
    last_tick_timestamp: number;
    facility_ac_power: number; // 0 to 100
}

// ===== GPU =====
export interface IGPUModel {
    key: string;
    model_name: string;
    vram: number;
    compute_power: number;
    heat_efficiency: number;
    reliability: number;
    purchase_cost: number;
    tier: number;
}

export interface IGPU {
    id: number;
    model_name: string;
    vram: number;
    compute_power: number;
    heat_efficiency: number;
    reliability: number;
    purchase_cost: number;
    is_active: number; // 0 or 1
    current_heat: number;
    current_load: number;
    overclock_multiplier: number; // 1.0 to 3.0
}

// ===== Job =====
export interface IJobTemplate {
    key: string;
    job_type: string;
    vram_usage: number;
    compute_usage: number;
    income_per_tick: number;
    tier: number;
}

export interface IJob {
    id: number;
    job_type: string;
    vram_usage: number;
    compute_usage: number;
    income_per_tick: number;
    assigned_gpu_id: number;
}

// ===== Upgrade =====
export interface IUpgrade {
    id: number;
    upgrade_key: string;
    level: number;
    multiplier_value: number;
}

// ===== Game State =====
export interface IGameState {
    player: IPlayerState;
    gpus: IGPU[];
    jobs: IJob[];
    upgrades: IUpgrade[];
}

// ===== Events =====
export interface IGameEvent {
    key: string;
    title: string;
    description: string;
    probability: number;
    duration_ticks: number;
    multiplier_type: 'income' | 'efficiency' | 'heat' | 'reliability';
    multiplier_value: number;
}

export interface IActiveEvent {
    event: IGameEvent;
    remaining_ticks: number;
}

// ===== Simulation Events (EventEmitter) =====
export type SimEventType =
    | 'tick'
    | 'money-changed'
    | 'gpu-added'
    | 'gpu-removed'
    | 'gpu-crashed'
    | 'job-assigned'
    | 'job-removed'
    | 'event-triggered'
    | 'event-expired'
    | 'autosaved'
    | 'offline-earnings'
    | 'tier-up'
    | 'show-job-selector'
    | 'upgrade-purchased';
