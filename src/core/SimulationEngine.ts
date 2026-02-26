import { GameState } from './GameState';
import { EventBus } from './EventBus';
import { DatabaseManager } from '../db/DatabaseManager';
import { EconomySystem } from '../systems/EconomySystem';
import { EventSystem } from '../systems/EventSystem';
import { UpgradeSystem } from '../systems/UpgradeSystem';

const AUTOSAVE_INTERVAL = 10; // Every 10 ticks
const OFFLINE_CAP_SECONDS = 8 * 60 * 60; // 8 hours

export class SimulationEngine {
    state: GameState;
    eventBus: EventBus;
    private db: DatabaseManager;
    private economySystem: EconomySystem;
    private eventSystem: EventSystem;
    upgradeSystem: UpgradeSystem;
    private tickTimer: number | null = null;
    private tickCount: number = 0;
    private running: boolean = false;

    constructor(db: DatabaseManager) {
        this.state = new GameState();
        this.eventBus = new EventBus();
        this.db = db;
        this.economySystem = new EconomySystem();
        this.eventSystem = new EventSystem();
        this.upgradeSystem = new UpgradeSystem();
    }

    async initialize(): Promise<void> {
        const savedState = this.db.loadGameState();
        this.state.loadFrom(savedState);

        // Calculate offline progression
        const now = Date.now();
        const lastTick = this.state.player.last_tick_timestamp;
        if (lastTick > 0) {
            const elapsedSeconds = Math.floor((now - lastTick) / 1000);
            if (elapsedSeconds > 5) {
                const offlineTicks = Math.min(elapsedSeconds, OFFLINE_CAP_SECONDS);
                const offlineEarnings = this.calculateOfflineEarnings(offlineTicks);
                this.state.player.money += offlineEarnings;
                this.state.player.lifetime_earnings += offlineEarnings;
                console.log(`[SIM] Offline for ${elapsedSeconds}s, earned $${offlineEarnings.toFixed(2)} (${offlineTicks} ticks simulated)`);
                this.eventBus.emit('offline-earnings', offlineEarnings, offlineTicks);
            }
        }

        this.state.player.last_tick_timestamp = now;
        console.log('[SIM] Initialized with state:', this.state.player);
    }

    private calculateOfflineEarnings(ticks: number): number {
        const incomePerTick = this.economySystem.calculateNetIncome(this.state);
        return incomePerTick * ticks * 0.5;
    }

    start(): void {
        if (this.running) return;
        this.running = true;
        this.tickTimer = window.setInterval(() => this.tick(), 1000);
        console.log('[SIM] Engine started');
    }

    stop(): void {
        if (!this.running) return;
        this.running = false;
        if (this.tickTimer !== null) {
            clearInterval(this.tickTimer);
            this.tickTimer = null;
        }
        console.log('[SIM] Engine stopped');
    }

    private tick(): void {
        this.tickCount++;
        this.state.player.tick_time++;
        this.state.player.last_tick_timestamp = Date.now();

        // --- Economy ---
        const netIncome = this.economySystem.calculateNetIncome(this.state);
        this.state.player.money += netIncome;
        if (netIncome > 0) {
            this.state.player.lifetime_earnings += netIncome;
        }

        // --- GPU heat / load simulation ---
        const coolingBonus = this.upgradeSystem.getCoolingBonus(this.state);
        const reliabilityBonus = this.upgradeSystem.getReliabilityBonus(this.state);
        const acPower = (this.state.player.facility_ac_power || 0) / 100;

        for (const gpu of this.state.gpus) {
            if (gpu.is_active) {
                const currentCompute = gpu.compute_power * (gpu.overclock_multiplier || 1.0);
                const jobs = this.state.getJobsForGPU(gpu.id);
                const loadRatio = jobs.reduce((s, j) => s + j.compute_usage, 0) / currentCompute;
                gpu.current_load = Math.min(1, loadRatio);

                // Heat rises with load, mitigated by cooling upgrades
                const overclockHeatPenalty = Math.pow(gpu.overclock_multiplier || 1.0, 2.5);
                const effectiveEfficiency = gpu.heat_efficiency + coolingBonus;

                let heatTarget = (gpu.current_load * overclockHeatPenalty) * (1 / Math.min(effectiveEfficiency, 0.99));
                heatTarget -= (heatTarget * 0.5 * acPower); // Up to 50% heat reduction at 100% AC

                gpu.current_heat += (heatTarget - gpu.current_heat) * 0.1;
                gpu.current_heat = Math.max(0, Math.min(1, gpu.current_heat));

                // Apply heat event multiplier
                for (const ae of this.state.activeEvents) {
                    if (ae.event.multiplier_type === 'heat') {
                        gpu.current_heat = Math.min(1, gpu.current_heat * ae.event.multiplier_value);
                    }
                }

                // Reliability check — GPU crash
                if (gpu.current_heat > 0.9) {
                    const effectiveReliability = Math.min(0.99, gpu.reliability + reliabilityBonus);
                    const crashRoll = Math.random();
                    if (crashRoll > effectiveReliability) {
                        gpu.is_active = 0;
                        gpu.current_load = 0;
                        console.log(`[SIM] GPU ${gpu.model_name} crashed! (heat: ${gpu.current_heat.toFixed(2)})`);
                        this.eventBus.emit('gpu-crashed', gpu);
                    }
                }
            }
        }

        // --- Events ---
        this.eventSystem.tick(this.state, this.eventBus);

        // --- Tier progression ---
        this.updateTier();

        // --- Emit tick ---
        this.eventBus.emit('tick', this.state);
        this.eventBus.emit('money-changed', this.state.player.money);

        // --- Autosave ---
        if (this.tickCount % AUTOSAVE_INTERVAL === 0) {
            this.save();
            this.eventBus.emit('autosaved');
        }
    }

    private updateTier(): void {
        const earnings = this.state.player.lifetime_earnings;
        let newTier = 1;
        if (earnings >= 1_000_000) newTier = 5;
        else if (earnings >= 100_000) newTier = 4;
        else if (earnings >= 10_000) newTier = 3;
        else if (earnings >= 1_000) newTier = 2;

        if (newTier !== this.state.player.tier_level) {
            const oldTier = this.state.player.tier_level;
            this.state.player.tier_level = newTier;
            console.log(`[SIM] Tier upgraded to ${newTier}!`);
            this.eventBus.emit('tier-up', { from: oldTier, to: newTier });
        }
    }

    getMaxGPUSlots(): number {
        return this.upgradeSystem.getMaxGPUCapacity(this.state);
    }

    canBuyMoreGPUs(): boolean {
        return this.state.gpus.length < this.getMaxGPUSlots();
    }

    prestige(): { earned: number } | null {
        // Need at least $100K lifetime to prestige
        if (this.state.player.lifetime_earnings < 100_000) return null;

        const prestigePoints = Math.floor(Math.sqrt(this.state.player.lifetime_earnings / 10000));
        this.state.player.prestige_points += prestigePoints;

        // Reset everything except prestige points
        this.stop();
        const savedPrestige = this.state.player.prestige_points;
        this.db.resetGameState();
        this.state = new GameState();
        this.state.player.prestige_points = savedPrestige;
        // Prestige bonus: +5% income per prestige point
        this.state.player.money = 500 + (savedPrestige * 50);
        this.state.player.last_tick_timestamp = Date.now();

        console.log(`[SIM] Prestige! Earned ${prestigePoints} points (total: ${savedPrestige})`);
        return { earned: prestigePoints };
    }

    getPrestigeMultiplier(): number {
        return 1.0 + (this.state.player.prestige_points * 0.05);
    }

    save(): void {
        this.db.saveGameState(this.state.toSerializable());
    }

    reset(): void {
        this.stop();
        this.db.resetGameState();
        this.state = new GameState();
        this.state.player.last_tick_timestamp = Date.now();
        this.eventBus.emit('tick', this.state);
    }
}
